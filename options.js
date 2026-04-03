document.querySelector('#ing').style.display='none';

function finishSaving(delayMs){
    setTimeout(()=>{
        document.querySelector('#save').style.display = 'block';
        document.querySelector('#ing').style.display = 'none';
    }, delayMs);
}

function parseListEntries(rawText){
    if(!rawText || !rawText.trim()){
        return [];
    }
    return rawText
        .split('\n')
        .map(v => v.trim().toLowerCase())
        .filter(v => v.length > 0);
}

function buildLegacyBypassList(bypassswitch, bypassdomain){
    var list = [
		"10.0.0.0/8",
		"127.0.0.0/8",
		"169.254.0.0/16",
		"172.16.0.0/12",
		"192.168.0.0/16",
		"224.0.0.0/4",
		"::/127",
        "<local>",
        "<localhost>",
        "*.local",
	];
    if(!bypassswitch){
        return list;
    }
    parseListEntries(bypassdomain).forEach(v=>{
        list.push(v);
        list.push("*."+v);
    });
    return list;
}

function buildReversePacScript(host, port, bypassswitch, bypassdomain){
    var wildcardPatterns = [];
    if(bypassswitch){
        parseListEntries(bypassdomain).forEach(v=>{
            wildcardPatterns.push(v);
            wildcardPatterns.push("*."+v);
        });
    }
    var pacHost = host.indexOf(':') !== -1 ? "[" + host + "]" : host;
    var proxy = "SOCKS5 " + pacHost + ":" + port;
    return [
        'var proxyPatterns = ' + JSON.stringify(wildcardPatterns) + ';',
        'var proxyServer = ' + JSON.stringify(proxy) + ';',
        'function matchHostPattern(host, pattern){',
        '  if (!pattern) return false;',
        '  if (pattern.indexOf("*.") === 0) {',
        '    var base = pattern.substring(2);',
        '    return host === base || host.endsWith("." + base);',
        '  }',
        '  return host === pattern;',
        '}',
        'function FindProxyForURL(url, host){',
        '  host = (host || "").toLowerCase();',
        '  for (var i = 0; i < proxyPatterns.length; i++) {',
        '    if (matchHostPattern(host, proxyPatterns[i])) {',
        '      return proxyServer;',
        '    }',
        '  }',
        '  return "DIRECT";',
        '}',
    ].join('\n');
}

if(navigator.language.toLowerCase().startsWith("zh-")){
    document.querySelector('#brook').style.display = 'none';
    document.querySelector('#shiliew').style.display = 'none';
}else{
    document.querySelector('#brookzh').style.display = 'none';
    document.querySelector('#shiliewzh').style.display = 'none';
}

chrome.storage.local.get('socks5switch', s => {
    s = s.socks5switch || 'on';
    if(s == "on"){
        document.querySelector('#socks5switch').checked = true;
    }
    if(s == "off"){
        document.querySelector('#socks5switch').checked = false;
    }
});
chrome.storage.local.get('socks5server', s => {
    s = s.socks5server || '';
    document.querySelector('#socks5server').value = s;
});
chrome.storage.local.get('bypassswitch', s =>{
    s = s.bypassswitch || 'on';
    if(s == "on"){
        document.querySelector('#bypassswitch').checked = true;
    }
    if(s == "off"){
        document.querySelector('#bypassswitch').checked = false;
    }
});
chrome.storage.local.get('bypassdomain', s =>{
    s = s.bypassdomain || "cn\napple.com";
    document.querySelector('#bypassdomain').value = s;
});
chrome.storage.local.get('routingmode', s =>{
    s = s.routingmode || 'legacy';
    document.querySelector('#routingmode').value = s;
});

document.querySelector('#save').addEventListener("click", async (e) => {
    document.querySelector('#save').style.display = 'none';
    document.querySelector('#ing').style.display = 'block';

    var socks5switch = document.querySelector('#socks5switch').checked;
    var socks5server = document.querySelector('#socks5server').value;
    var bypassswitch = document.querySelector('#bypassswitch').checked;
    var bypassdomain = document.querySelector('#bypassdomain').value;
    var routingmode = document.querySelector('#routingmode').value || 'legacy';

    if(socks5switch){
        if(!/.+:\d+/.test(socks5server)){
            alert("Invalid socks5 proxy address");
            finishSaving(0);
            return;
        }
    }
    chrome.storage.local.set({"socks5switch": socks5switch ? 'on' : 'off'});
    chrome.storage.local.set({"socks5server": socks5server});
    chrome.storage.local.set({"bypassswitch": bypassswitch ? 'on' : 'off'});
    chrome.storage.local.set({"bypassdomain": bypassdomain});
    chrome.storage.local.set({"routingmode": routingmode});

    if(!socks5switch){
        chrome.proxy.settings.set({
            value: {
                mode: "system",
            },
        },()=>{
            finishSaving(2000);
        });
        return;
    }

    var host = socks5server.substring(0, socks5server.lastIndexOf(':')).replace('[', '').replace(']', '');
    var port = socks5server.substring(socks5server.lastIndexOf(':')+1);
    if(routingmode === 'reverse'){
        var pacData = buildReversePacScript(host, port, bypassswitch, bypassdomain);
        chrome.proxy.settings.set({
            value: {
                mode: "pac_script",
                pacScript: {
                    data: pacData,
                },
            },
        },()=>{
            finishSaving(1000);
        });
        return;
    }

    var l = buildLegacyBypassList(bypassswitch, bypassdomain);
    chrome.proxy.settings.set({
        value: {
            mode: "fixed_servers",
            rules: {
                singleProxy: {
                    scheme: "socks5",
                    host: host,
                    port: parseInt(port),
                },
                bypassList: l,
            },
        },
    },()=>{
        finishSaving(1000);
    });
});
