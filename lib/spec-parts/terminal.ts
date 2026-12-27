// The terminal spec part (ADR 0137 D9): the same input as terminal(), checked by the same terminalIssues, so a quote or number mistake
// reads the same in a spec as in the DSL (at its place in the spec). A slot is the new fragment form {"slot": …, "hint"?: …}.
import {TERMINAL_MAX, terminalIssues} from '../dsl/terminal.ts';
import {list, object, oneOf, text} from '../spec-kit.ts';
import type {JsonSchema, PartDef} from '../spec-kit.ts';

export function defineTerminalPart<Result>(builder: (input: never) => Result): PartDef<Result> {
  // built when the part is, not on import (test/side-effects.test.ts)
  const PROMPT: JsonSchema = {type: 'string', maxLength: TERMINAL_MAX.prompt, description: "The prompt instead of the shell's (PS>, $, >): 'PS C:\\work>', '(.venv) $'. An empty string draws none."};
  const SLOT: JsonSchema = object({
    slot: text('The sample value the learner replaces with their own ("Taro Yamada"): drawn on a soft ground with an underline, copied as it is.', TERMINAL_MAX.slot),
    hint: text('What to put there ("自分の名前"): read out, in the PowerPoint alt text and in the copy notice; not drawn.', TERMINAL_MAX.hint),
  }, ['slot']);
  const CMD: JsonSchema = {oneOf: [
    {type: 'string', minLength: 1, maxLength: TERMINAL_MAX.cmd, description: 'The command as typed.'},
    list({oneOf: [{type: 'string', maxLength: TERMINAL_MAX.cmd, description: 'Characters of the command (a space alone is fine).'}, SLOT]}, TERMINAL_MAX.cmd, 1),
  ], description: 'The command: a string, or strings and {"slot"} pieces in order (quotes may open before a slot and close after it). 300 characters in all.'};
  return {
    type: 'terminal',
    description: 'Command-line steps as a terminal window: each line is a command (after the prompt, with a number in the left gutter and a short note in the right column), output (muted, with an OK mark for the expected output) or a comment. A slot marks the value a learner replaces. A long command breaks only at spaces outside quotes, each broken line ending in the shell\'s continuation mark, so it still runs typed as drawn. Commands, output and prompts are not read by the spelling checks. In serve and site, each command gets a copy button. Use it for the steps of a hands-on session, not a table of commands.',
    schema: object({
      type: {const: 'terminal'},
      shell: {...oneOf('powershell', 'bash', 'cmd'), description: 'The shell: its prompt, continuation mark (` \\ ^), comment mark (# or REM) and quoting rules.'},
      title: text('The window\'s title (default: the shell\'s name).', TERMINAL_MAX.title),
      prompt: PROMPT,
      lines: list(object({
        cmd: CMD,
        out: {type: 'string', maxLength: TERMINAL_MAX.out, description: 'A line of output, drawn as it is (its spaces kept).'},
        comment: text('A comment line, after the shell\'s comment mark.', TERMINAL_MAX.comment),
        n: {oneOf: [{type: 'boolean'}, {type: 'integer', minimum: 1, maximum: TERMINAL_MAX.n}], description: 'cmd only: true numbers the commands from the top (①②③); a number (1 to 20) sets it. Numbers only grow (true or 1 to 20; leave it out for no number).'},
        prompt: PROMPT,
        ok: {type: 'boolean', description: 'out only: true (the only value) draws the mark of the expected output.'},
        note: text('cmd and out: a word in the right column (20 characters reads best).', TERMINAL_MAX.note),
      }, []), TERMINAL_MAX.lines, 1),
    }, ['type', 'shell', 'lines']),
    example: {type: 'terminal', shell: 'powershell', title: 'acme を入れる', lines: [
      {comment: '版を確かめる'},
      {cmd: 'acme --version', n: true, note: '入っているか'},
      {out: 'acme 2.1.0', ok: true},
      {cmd: ['acme config set user.name "', {slot: 'Taro Yamada', hint: '自分の名前'}, '"'], n: true, note: '名前を設定'},
    ]},
    check(part, at, issues) {
      for (const {path, message} of terminalIssues({shell: part['shell'], title: part['title'], prompt: part['prompt'], lines: part['lines']})) issues.push({path: `${at}.${path}`, message});
    },
    build(part) {
      const {type: _type, ...input} = part;
      return builder(input as never);
    },
  };
}
