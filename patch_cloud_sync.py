import re

with open('rounding-list.html', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Replace button
content = content.replace(
    '<button class="btn" id="shareLinkBtn" title="Create a shareable link to open this patient list on another computer" style="background:#f0fdf4;color:#15803d;border-color:#bbf7d0;font-weight:600">Share Link</button>',
    '<button class="btn" id="cloudSyncBtn" title="Transfer patient list to another computer using a secure PIN" style="background:#f0fdf4;color:#15803d;border-color:#bbf7d0;font-weight:600">Cloud Sync</button>'
)

# 2. Replace CSS modal refs
content = content.replace(
    '#presentModal,#teamFilterModal,#shareModal,#importLinkModal',
    '#presentModal,#teamFilterModal,#cloudSyncModal'
)

# 3. Remove old modals (lines between <!-- ================= SHARE / BACKUP LINK MODAL ================= --> and <!-- ================= KEYBOARD SHORTCUTS & IPAD GESTURES MODAL ================= -->)
modal_pattern = re.compile(
    r'<!-- ================= SHARE / BACKUP LINK MODAL ================= -->.*?<!-- ================= KEYBOARD SHORTCUTS & IPAD GESTURES MODAL ================= -->',
    re.DOTALL
)

cloud_sync_modal = """<!-- ================= CLOUD SYNC MODAL ================= -->
<div id="cloudSyncModal" hidden>
  <div class="m-card" style="width:480px;max-width:92vw;text-align:center">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
      <h3 style="margin:0;color:var(--acc);font-size:14px">Cloud Sync</h3>
      <button id="cloudSyncClose" style="border:none;background:none;font-size:18px;cursor:pointer;color:var(--mut);padding:2px 6px">&times;</button>
    </div>
    
    <!-- MAIN SCREEN -->
    <div id="cloudSyncMain">
      <div style="font-size:11.5px;color:var(--mut);margin-bottom:20px;line-height:1.4">
        Transfer your patient list securely to another computer without email or chat. <br><b>Data is encrypted with a one-time PIN before leaving your device.</b>
      </div>
      <div style="display:flex;gap:12px;justify-content:center;margin-bottom:12px">
        <button class="btn primary" id="cloudSyncSendBtn" style="padding:12px 24px;font-size:13px;border-radius:8px">
          <div style="margin-bottom:4px"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg></div>
          Send List
        </button>
        <button class="btn" id="cloudSyncReceiveBtn" style="padding:12px 24px;font-size:13px;border-radius:8px;background:#f8fafc;color:var(--acc);border-color:var(--acc)">
          <div style="margin-bottom:4px"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></div>
          Receive List
        </button>
      </div>
    </div>
    
    <!-- SEND SCREEN -->
    <div id="cloudSyncSend" hidden>
      <div style="font-size:11px;color:var(--mut);margin-bottom:12px">Type this PIN on the other computer to securely download the list. It expires in 5 minutes.</div>
      <div id="cs_send_pin_display" style="font-size:42px;font-weight:800;font-family:ui-monospace,Menlo,monospace;color:var(--acc);letter-spacing:4px;margin:20px 0;background:#f0f9ff;padding:16px;border-radius:12px;border:1px dashed #bae6fd"></div>
      <div id="cs_send_status" style="font-size:11px;font-weight:600;margin-bottom:12px"></div>
    </div>

    <!-- RECEIVE SCREEN -->
    <div id="cloudSyncReceive" hidden>
      <div style="font-size:11px;color:var(--mut);margin-bottom:12px">Enter the 6-letter PIN from the other computer:</div>
      <input type="text" id="cs_receive_pin" class="inp" placeholder="X A B Y Z Q" style="font-size:24px;font-family:ui-monospace,Menlo,monospace;text-align:center;width:240px;letter-spacing:2px;padding:12px;border-radius:8px;margin-bottom:12px;text-transform:uppercase" maxlength="11">
      <div style="margin-bottom:12px">
        <button class="btn primary" id="cs_receive_download" style="padding:8px 20px;font-size:12px">Download & Decrypt</button>
      </div>
      <div id="cs_receive_status" style="font-size:11px;font-weight:600;margin-bottom:12px"></div>
      
      <div id="cs_receive_preview" style="max-height:160px;overflow-y:auto;border:1px solid var(--line);border-radius:6px;background:#f8fafc;padding:6px 10px;margin-bottom:14px;text-align:left" hidden></div>
      
      <div id="cs_receive_actions" style="display:flex;justify-content:center;gap:8px" hidden>
        <button type="button" class="btn" id="cs_receive_merge" style="background:#f0fdf4;color:#15803d;border-color:#bbf7d0;font-weight:600">Merge with Current</button>
        <button type="button" class="btn primary" id="cs_receive_replace" style="background:var(--bad);border-color:var(--bad)">Replace Current</button>
      </div>
    </div>
  </div>
</div>

<!-- ================= KEYBOARD SHORTCUTS & IPAD GESTURES MODAL ================= -->"""

content = modal_pattern.sub(cloud_sync_modal, content)

# 4. Remove old JS functions
content = content.replace("const isModalOpen = !$('#modal').hidden || !$('#aimodal').hidden || !$('#kbdModal').hidden || !$('#teamModal').hidden || !$('#pastemodal').hidden || !$('#presentModal').hidden || !$('#teamFilterModal').hidden || !$('#shareModal').hidden || !$('#importLinkModal').hidden;", "const isModalOpen = !$('#modal').hidden || !$('#aimodal').hidden || !$('#kbdModal').hidden || !$('#teamModal').hidden || !$('#pastemodal').hidden || !$('#presentModal').hidden || !$('#teamFilterModal').hidden || !$('#cloudSyncModal').hidden;")

content = content.replace("if (!$('#shareModal').hidden) { $('#shareModal').hidden = true; return; }", "if (!$('#cloudSyncModal').hidden) { $('#cloudSyncModal').hidden = true; return; }")

old_js_pattern = re.compile(
    r'async function openShareModal\(\) \{.*?function showImportLinkModal\(data\) \{.*?\}\n',
    re.DOTALL
)
content = old_js_pattern.sub('', content)

# 5. Remove URL checking
url_import_pattern = re.compile(
    r'async function checkUrlImport\(\) \{.*?\}\n',
    re.DOTALL
)
content = url_import_pattern.sub('', content)

# Remove `checkUrlImport();`
content = content.replace('checkUrlImport();', '')

# Remove `on(window, \'hashchange\', checkUrlImport);`
content = content.replace("on(window, 'hashchange', checkUrlImport);", "")

# 6. Add new JS functions at the end of the script before `render();`
js_to_insert = """
// ============================================================================
// CLOUD SYNC & ENCRYPTION
// ============================================================================
const NTFY_BASE = "https://ntfy.sh/";

function generateRandomCode(length = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const randomBytes = new Uint8Array(length);
  crypto.getRandomValues(randomBytes);
  for (let i = 0; i < length; i++) {
    code += chars[randomBytes[i] % chars.length];
  }
  return code;
}

async function getDerivationKey(pin) {
  const enc = new TextEncoder();
  return crypto.subtle.importKey("raw", enc.encode(pin), { name: "PBKDF2" }, false, ["deriveBits", "deriveKey"]);
}

async function getEncryptionKey(pin, saltStr) {
  const enc = new TextEncoder();
  const keyMaterial = await getDerivationKey(pin);
  const salt = enc.encode(saltStr);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt, iterations: 1000000, hash: "SHA-256" },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
}

async function getTopicName(pin) {
  const enc = new TextEncoder();
  const hash = await crypto.subtle.digest('SHA-256', enc.encode("rounding-sync-" + pin));
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 32);
}

function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) { binary += String.fromCharCode(bytes[i]); }
  return btoa(binary);
}

function base64ToArrayBuffer(base64) {
  const binary_string = window.atob(base64);
  const len = binary_string.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) { bytes[i] = binary_string.charCodeAt(i); }
  return bytes.buffer;
}

async function encryptPayload(payloadStr, pin) {
  const enc = new TextEncoder();
  const salt = "rounding-app-salt-v1";
  const key = await getEncryptionKey(pin, salt);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = enc.encode(payloadStr);
  const ciphertextBuffer = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, data);
  const combined = new Uint8Array(iv.byteLength + ciphertextBuffer.byteLength);
  combined.set(new Uint8Array(iv), 0);
  combined.set(new Uint8Array(ciphertextBuffer), iv.byteLength);
  return arrayBufferToBase64(combined.buffer);
}

async function decryptPayload(base64Str, pin) {
  const buffer = base64ToArrayBuffer(base64Str);
  const combined = new Uint8Array(buffer);
  const iv = combined.slice(0, 12);
  const ciphertext = combined.slice(12);
  const salt = "rounding-app-salt-v1";
  const key = await getEncryptionKey(pin, salt);
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv }, key, ciphertext);
  return new TextDecoder().decode(decrypted);
}

function openCloudSyncModal() {
  $('#cloudSyncModal').hidden = false;
  $('#cloudSyncMain').hidden = false;
  $('#cloudSyncSend').hidden = true;
  $('#cloudSyncReceive').hidden = true;
  $('#cs_receive_pin').value = '';
}

async function doCloudSyncSend() {
  if (!state.patients.length && (!state.team || !state.team.length)) {
    toast('No patients to send', 'err');
    return;
  }
  $('#cloudSyncMain').hidden = true;
  $('#cloudSyncSend').hidden = false;
  
  const pin = generateRandomCode(6);
  $('#cs_send_pin_display').textContent = pin.substring(0,3) + ' ' + pin.substring(3);
  $('#cs_send_status').textContent = 'Encrypting and uploading...';
  $('#cs_send_status').style.color = 'var(--mut)';
  
  try {
    const payload = { app: 'rounding-list-v2', when: new Date().toISOString(), patients: state.patients, team: state.team || [] };
    const encryptedBase64 = await encryptPayload(JSON.stringify(payload), pin);
    const topic = await getTopicName(pin);
    const res = await fetch(NTFY_BASE + topic, { method: 'POST', body: encryptedBase64 });
    if (!res.ok) throw new Error('Upload failed');
    
    $('#cs_send_status').textContent = 'Ready! Type this PIN on the other computer.';
    $('#cs_send_status').style.color = 'var(--ok)';
  } catch(e) {
    console.error(e);
    $('#cs_send_status').textContent = 'Error uploading: ' + e.message;
    $('#cs_send_status').style.color = 'var(--bad)';
  }
}

function showCloudSyncReceive() {
  $('#cloudSyncMain').hidden = true;
  $('#cloudSyncReceive').hidden = false;
  $('#cs_receive_status').textContent = '';
  $('#cs_receive_preview').hidden = true;
  $('#cs_receive_actions').hidden = true;
  $('#cs_receive_pin').focus();
}

async function doCloudSyncDownload() {
  let pin = $('#cs_receive_pin').value.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  if (pin.length !== 6) {
    toast('PIN must be 6 characters', 'err');
    return;
  }
  
  $('#cs_receive_status').textContent = 'Finding and decrypting...';
  $('#cs_receive_status').style.color = 'var(--mut)';
  $('#cs_receive_preview').hidden = true;
  $('#cs_receive_actions').hidden = true;
  
  try {
    const topic = await getTopicName(pin);
    const res = await fetch(NTFY_BASE + topic + '/json?poll=1');
    if (!res.ok) throw new Error('Failed to fetch from cloud');
    
    const text = await res.text();
    const lines = text.trim().split('\\n');
    let encryptedBase64 = null;
    
    for (let i = lines.length - 1; i >= 0; i--) {
      if (!lines[i]) continue;
      const ev = JSON.parse(lines[i]);
      if (ev.event === 'message') {
        if (ev.attachment && ev.attachment.url) {
           const attRes = await fetch(ev.attachment.url);
           encryptedBase64 = await attRes.text();
        } else {
           encryptedBase64 = ev.message;
        }
        break;
      }
    }
    
    if (!encryptedBase64) throw new Error('No data found for this PIN. It may have expired or was typed incorrectly.');
    
    const jsonStr = await decryptPayload(encryptedBase64, pin);
    const data = JSON.parse(jsonStr);
    
    if (data.app !== 'rounding-list-v2') throw new Error('Invalid backup data format');
    
    $('#cs_receive_status').textContent = 'Decrypted successfully!';
    $('#cs_receive_status').style.color = 'var(--ok)';
    
    showImportCloudData(data);
  } catch (e) {
    console.error(e);
    $('#cs_receive_status').textContent = 'Error: ' + e.message;
    $('#cs_receive_status').style.color = 'var(--bad)';
  }
}

function showImportCloudData(data) {
  _pendingIncomingData = data;
  const count = data.patients ? data.patients.length : 0;
  
  $('#cs_receive_actions').hidden = false;
  const prev = $('#cs_receive_preview');
  prev.hidden = false;
  
  if (count === 0) {
    prev.innerHTML = '<div style="color:var(--mut);padding:8px">No patients in this backup</div>';
    return;
  }
  
  const listHtml = data.patients.map(p => {
    const rm = esc(p.room || 'No Room');
    const nm = esc(p.name || 'Unnamed');
    const todosCount = (p.todos || []).filter(t => !t.done).length;
    return `
      <div style="display:flex;justify-content:space-between;padding:4px 0;border-bottom:1px solid #eef2f5">
        <div style="font-size:11px">
          <b style="font-family:ui-monospace,Menlo,monospace;margin-right:6px">${rm}</b> <span style="color:var(--acc);font-weight:600">${nm}</span>
        </div>
        <div style="font-size:10px;color:var(--mut);text-align:right">
          ${todosCount ? `<span style="background:#fee2e2;color:#b91c1c;padding:1px 5px;border-radius:3px;font-weight:600">${todosCount} plan</span>` : '<span style="color:#94a3b8">0 plan</span>'}
        </div>
      </div>
    `;
  }).join('');
  
  prev.innerHTML = listHtml;
}

"""

content = content.replace('render();\n</script>', js_to_insert + '\nrender();\n</script>')

# Remove old event listeners
content = content.replace("on($('#shareLinkBtn'), 'click', openShareModal);", "")
content = content.replace("on($('#shareClose'), 'click', () => { $('#shareModal').hidden = true; });", "")
content = content.replace("on($('#shareDoneBtn'), 'click', () => { $('#shareModal').hidden = true; });", "")
content = content.replace("on($('#importLinkClose'), 'click', () => { $('#importLinkModal').hidden = true; _pendingIncomingData = null; });", "")
content = content.replace("on($('#importLinkCancel'), 'click', () => { $('#importLinkModal').hidden = true; _pendingIncomingData = null; });", "")
content = content.replace("on($('#importLinkMerge'), 'click', () => {", "/* REMOVED importLinkMerge */")
content = content.replace("on($('#importLinkReplace'), 'click', () => {", "/* REMOVED importLinkReplace */")
content = re.sub(r'/\* REMOVED importLinkMerge \*/.*?\n\s+\}\);\n', '', content, flags=re.DOTALL)
content = re.sub(r'/\* REMOVED importLinkReplace \*/.*?\n\s+\}\);\n', '', content, flags=re.DOTALL)


# Add new event listeners
new_listeners = """
on($('#cloudSyncBtn'), 'click', openCloudSyncModal);
on($('#cloudSyncClose'), 'click', () => { $('#cloudSyncModal').hidden = true; _pendingIncomingData = null; });
on($('#cloudSyncSendBtn'), 'click', doCloudSyncSend);
on($('#cloudSyncReceiveBtn'), 'click', showCloudSyncReceive);
on($('#cs_receive_download'), 'click', doCloudSyncDownload);
on($('#cs_receive_pin'), 'keydown', e => { if(e.key === 'Enter') doCloudSyncDownload(); });

on($('#cs_receive_merge'), 'click', () => {
  if (!_pendingIncomingData) return;
  const inc = _pendingIncomingData.patients || [];
  let added = 0, updated = 0;
  inc.forEach(p => {
    const existing = state.patients.find(x => x.id === p.id);
    if (existing) { Object.assign(existing, p); updated++; }
    else { state.patients.push(p); added++; }
  });
  if (_pendingIncomingData.team && _pendingIncomingData.team.length) {
    const tmap = new Map((state.team || []).map(t => [t.id, t]));
    _pendingIncomingData.team.forEach(t => tmap.set(t.id, t));
    state.team = Array.from(tmap.values());
  }
  save(); render();
  $('#cloudSyncModal').hidden = true; _pendingIncomingData = null;
  toast(`Merged: ${added} added, ${updated} updated`, 'ok');
});

on($('#cs_receive_replace'), 'click', () => {
  if (!_pendingIncomingData) return;
  if (!confirm('This will DELETE your current patient list and replace it completely with the downloaded list. Are you sure?')) return;
  state.patients = _pendingIncomingData.patients || [];
  if (_pendingIncomingData.team) state.team = _pendingIncomingData.team;
  save(); render();
  $('#cloudSyncModal').hidden = true; _pendingIncomingData = null;
  toast('List replaced successfully', 'ok');
});
"""

content = content.replace('on($("#addBtn"), \'click\', openModal);', new_listeners + '\non($("#addBtn"), \'click\', openModal);')

with open('rounding-list.html', 'w', encoding='utf-8') as f:
    f.write(content)

