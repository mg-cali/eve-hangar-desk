/** JSON for an inline script. `<` becomes `\u003c` so a value cannot close the script tag. */
export function jsonForInlineScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function page(title: string, script: string, message: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'" />
    <title>${title}</title>
    <style>
      body { margin:0; min-height:100vh; display:grid; place-items:center; background:#08090c; color:#e8eaef; font: 15px/1.5 system-ui, sans-serif; }
      p { color:#8b919c; }
    </style>
  </head>
  <body>
    <p>${message}</p>
    <script>${script}</script>
  </body>
</html>`;
}

export function eveCallbackErrorPage(error: string): string {
  const msg = jsonForInlineScript(error);
  return page(
    "EVE login failed",
    `if (window.opener) { window.opener.postMessage({ type: "eve-sso", ok: false, error: ${msg} }, window.location.origin); setTimeout(function(){ window.close(); }, 800); } else { location.replace("/?eve=error"); }`,
    "Authorization failed. You can close this window.",
  );
}

export function eveCallbackSuccessPage(characterId: number): string {
  const id = Number.isInteger(characterId) ? characterId : 0;
  return page(
    "Character linked",
    `function allowed(url){try{var u=new URL(url);return u.protocol==="https:"&&u.hostname==="login.eveonline.com";}catch(e){return false;}}var pending=true;window.addEventListener("message",function(ev){if(ev.origin!==window.location.origin)return;if(ev.data&&ev.data.type==="eve-sso-next"&&allowed(ev.data.url)){pending=false;location.replace(ev.data.url);}if(ev.data&&ev.data.type==="eve-sso-done"){pending=false;window.close();}});if(window.opener){window.opener.postMessage({type:"eve-sso",ok:true,characterId:${id}},window.location.origin);}setTimeout(function(){if(pending)window.close();},15000);`,
    "Character linked. Pick the next one if the login screen returns…",
  );
}
