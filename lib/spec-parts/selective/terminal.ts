import {defineTerminalPart} from '../terminal.ts';
import {terminal} from '../../bands/terminal.ts';

export const terminalPart = /* @__PURE__ */ defineTerminalPart<ReturnType<typeof terminal>>(terminal);
