// Trình soạn mã CodeMirror 6: tô màu, gợi ý lệnh, tô dòng đang chạy và dòng lỗi.
import { basicSetup } from 'codemirror';
import { EditorView, keymap, Decoration, placeholder } from '@codemirror/view';
import { EditorState, StateField, StateEffect, Compartment } from '@codemirror/state';
import { indentWithTab } from '@codemirror/commands';
import { python, pythonLanguage } from '@codemirror/lang-python';
import { cpp, cppLanguage } from '@codemirror/lang-cpp';
import { indentUnit } from '@codemirror/language';
const setRun = StateEffect.define(), setErr = StateEffect.define();
const marks = StateField.define({ create: () => ({ run: 0, err: 0, d: Decoration.none }), update(v, tr) { let { run, err } = v, ch = tr.docChanged; if (ch) { run = 0; err = 0; } for (const e of tr.effects) { if (e.is(setRun)) { run = e.value; ch = true; } if (e.is(setErr)) { err = e.value; ch = true; } } if (!ch) return v; const r = [], n = tr.state.doc.lines, add = (l, c) => { if (l >= 1 && l <= n) r.push(Decoration.line({ class: c }).range(tr.state.doc.line(l).from)); }; if (err) add(err, 'cm-errLine'); if (run && run !== err) add(run, 'cm-runLine'); r.sort((a, b) => a.from - b.from); return { run, err, d: Decoration.set(r) }; }, provide: f => EditorView.decorations.from(f, v => v.d) });
const theme = EditorView.theme({ '&': { height: '100%', fontSize: '14px', backgroundColor: '#fff' }, '.cm-scroller': { fontFamily: '"Cascadia Code", Consolas, "SF Mono", Menlo, monospace', lineHeight: '1.55' }, '.cm-gutters': { backgroundColor: '#f6f7f9', color: '#77818d', border: 'none' }, '&.cm-focused': { outline: 'none' }, '.cm-runLine': { backgroundColor: '#fff3b8 !important' }, '.cm-errLine': { backgroundColor: '#ffd9d9 !important' }, '.cm-activeLine': { backgroundColor: '#f3f6fa' } });
const source = api => cx => {
  const m = cx.matchBefore(/[\w]+\.\w*(\.\w*)?/); if (m) { const parts = m.text.split('.'), pre = parts.pop(), key = parts.join('.'); const l = api[key]; return l ? { from: m.to - pre.length, options: l.map(x => ({ label: x, type: 'method' })), validFor: /^\w*$/ } : null; }
  const w = cx.matchBefore(/\w+/); if (!w || (w.from === w.to && !cx.explicit)) return null; return { from: w.from, options: Object.keys(api).filter(k => !k.includes('.')).map(x => ({ label: x, type: 'variable' })).concat((api.$ || []).map(x => ({ label: x, type: 'constant' }))), validFor: /^\w*$/ };
};
export function makeEditor(parent, lang, doc, onChange, api, o = {}) {
  const comp = new Compartment(), pack = l => [indentUnit.of(l === 'py' ? '    ' : '  '), l === 'py' ? python() : cpp(), (l === 'py' ? pythonLanguage : cppLanguage).data.of({ autocomplete: source(api) })];
  const v = new EditorView({ parent, state: EditorState.create({ doc, extensions: [basicSetup, keymap.of([indentWithTab]), comp.of(pack(lang)), o.placeholder ? placeholder(() => { const d = document.createElement('div'); d.className = 'ph'; d.textContent = o.placeholder; return d; }) : [], o.onPaste ? EditorView.domEventHandlers({ paste: e => { const t = e.clipboardData?.getData('text/plain'); if (t && o.onPaste(t)) { e.preventDefault(); return true; } return false; } }) : [], marks, theme, EditorView.contentAttributes.of({ 'aria-label': o.label || (lang === 'py' ? 'Mã Python' : 'Mã C++') }), EditorView.updateListener.of(u => { if (u.docChanged) onChange(u.state.doc.toString()); })] }) });
  return { view: v, setLang: l => v.dispatch({ effects: comp.reconfigure(pack(l)) }), sel: () => { const r = v.state.selection.main; return r.to - r.from; }, top: () => v.dispatch({ selection: { anchor: 0 }, scrollIntoView: true }), get: () => v.state.doc.toString(), set: t => v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: t } }), run: l => { if (v.state.field(marks).run !== l) v.dispatch({ effects: setRun.of(l) }); }, err: l => { v.dispatch({ effects: setErr.of(l), ...(l && l <= v.state.doc.lines ? { selection: { anchor: v.state.doc.line(l).from }, scrollIntoView: true } : {}) }); } };
}
