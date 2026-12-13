// The command console: ` (backquote) or Menu > Console. `help` lists every command except the secret ones.
const $ = (id) => document.getElementById(id);

export function makeConsole({ commands, setModal }) {
  const box = $('cons'), log = $('conslog'), input = $('consin');
  const history = [];
  let back = 0;
  const print = (text, kind = '') => {
    for (const line of String(text).split('\n')) {
      const p = document.createElement('div');
      p.textContent = line;
      if (kind) p.className = kind;
      log.append(p);
    }
    while (log.children.length > 80) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  };
  const open = () => {
    box.hidden = false; setModal(true);
    if (!log.children.length) print('Type help for a list of commands.', 'dim');
    setTimeout(() => input.focus(), 0);
  };
  const close = () => { box.hidden = true; input.blur(); setModal(false); };
  const run = (line) => {
    const words = line.trim().split(/\s+/).filter(Boolean);
    if (!words.length) return;
    print('> ' + line.trim(), 'dim');
    const name = words[0].toLowerCase(), c = commands[name];
    if (!c) { print(`Unknown command: ${name}. Type help.`, 'bad'); return; }
    try { const out = c.run(words.slice(1).map((w) => w.toLowerCase()), { print, close }); if (out) print(out); }
    catch (e) { print('That did not work: ' + e.message, 'bad'); }
  };
  commands.help = { help: 'list the commands', run: () => Object.entries(commands).filter(([, c]) => !c.secret).map(([n, c]) => `${(n + (c.args ? ' ' + c.args : '')).padEnd(26)} ${c.help}`).join('\n') };
  commands.clear = { help: 'clear this window', run: () => { log.textContent = ''; } };
  commands.close = { help: 'close the console (or press ` / Esc)', run: () => close() };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { const v = input.value; input.value = ''; if (v.trim()) { history.push(v); back = history.length; } run(v); }
    else if (e.key === 'Escape' || e.code === 'Backquote') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowUp' && back > 0) { e.preventDefault(); input.value = history[--back]; }
    else if (e.key === 'ArrowDown') { e.preventDefault(); back = Math.min(history.length, back + 1); input.value = history[back] || ''; }
  });
  $('consclose').onclick = close;
  return { open, close, toggle: () => (box.hidden ? open() : close()), get isOpen() { return !box.hidden; }, print };
}
