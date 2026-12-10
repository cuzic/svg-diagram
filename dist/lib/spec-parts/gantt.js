import { DATE, dayOf, id, isDay, items, list, mustExist, object, oneOf, text, withoutType } from '../spec-kit.js';
export function defineGanttPart(builder) {
    return {
        type: 'gantt',
        anchors: 'rows',
        description: 'A Gantt chart: tasks as bars on a calendar, grouped by sections, with milestones, progress and arrows from the tasks a task waits for. Dates are YYYY-MM-DD; give `today` to draw the line of today. With `actual: true`, each task\'s `actual` dates are drawn under its plan (plan and actual rows).',
        schema: object({
            type: { const: 'gantt' },
            rows: list({ oneOf: [
                    object({ section: text('The name of a group of tasks.', 40) }, ['section']),
                    object({
                        label: text('The task.', 40),
                        id: id('Needed to be named in `after`.'),
                        start: DATE,
                        end: { ...DATE, description: 'The last day (inclusive). Or give days.' },
                        days: { type: 'integer', minimum: 1, maximum: 730, description: 'How many days, instead of end.' },
                        milestone: { type: 'boolean', description: 'true: one day, drawn as a diamond.' },
                        progress: { type: 'number', minimum: 0, maximum: 1, description: 'How much is done, 0 to 1.' },
                        after: { oneOf: [id('A task id.'), { type: 'array', items: id('A task id.'), minItems: 1, maxItems: 5 }], description: 'The tasks this one waits for.' },
                        tone: oneOf('danger', 'accent', 'muted'),
                        actual: { ...object({
                                start: DATE,
                                end: { ...DATE, description: 'The last day it took (inclusive). Leave end and days out while it is in progress (drawn up to today).' },
                                days: { type: 'integer', minimum: 1, maximum: 730, description: 'How many days it took, instead of end.' },
                            }, ['start']), description: 'What actually happened (only with actual: true on the gantt). A milestone gives start only.' },
                    }, ['label', 'start']),
                ] }, 30, 1),
            actual: { type: 'boolean', description: 'true: two rows per task, the plan (pale) over the actual (solid, from each task\'s actual), with a legend; progress is not used then.' },
            today: { ...DATE, description: 'Today, for the line of today (YYYY-MM-DD).' },
            todayLabel: text('The word on the line of today.', 20),
            from: { ...DATE, description: 'Where the calendar starts (default: the first start).' },
            to: { ...DATE, description: 'Where the calendar ends (default: the last end).' },
        }, ['type', 'rows']),
        example: { type: 'gantt', today: '2026-10-26', rows: [{ section: '設計' }, { id: 'req', label: '要件定義', start: '2026-10-05', end: '2026-10-16', progress: 1 }, { id: 'ui', label: '画面設計', start: '2026-10-19', end: '2026-10-30', progress: 0.5, after: 'req' }, { section: '開発' }, { id: 'app', label: '実装', start: '2026-11-02', end: '2026-11-20', after: 'ui' }, { label: 'リリース', start: '2026-11-24', milestone: true, after: 'app' }] },
        check(part, at, issues) {
            const tasks = items(part, 'rows').filter(r => r['section'] === undefined);
            const ids = new Set(tasks.flatMap(t => typeof t['id'] === 'string' ? [t['id']] : []));
            items(part, 'rows').forEach((r, i) => {
                if (r['section'] !== undefined)
                    return;
                for (const k of ['start', 'end'])
                    if (r[k] !== undefined && !isDay(r[k]))
                        issues.push({ path: `${at}.rows[${i}].${k}`, message: `"${String(r[k])}" is not a day written YYYY-MM-DD` });
                if (r['end'] !== undefined && r['days'] !== undefined)
                    issues.push({ path: `${at}.rows[${i}].days`, message: 'give end or days, not both' });
                if (isDay(r['start']) && isDay(r['end']) && dayOf(r['end']) < dayOf(r['start']))
                    issues.push({ path: `${at}.rows[${i}].end`, message: 'is before start' });
                if (r['milestone'] !== true && r['end'] === undefined && r['days'] === undefined)
                    issues.push({ path: `${at}.rows[${i}]`, message: 'needs end, days, or milestone: true' });
                const act = r['actual'];
                if (act !== undefined && act !== null && typeof act === 'object' && !Array.isArray(act)) {
                    const a = act, ap = `${at}.rows[${i}].actual`;
                    if (part['actual'] !== true)
                        issues.push({ path: ap, message: 'needs actual: true on the gantt' });
                    for (const k of ['start', 'end'])
                        if (a[k] !== undefined && !isDay(a[k]))
                            issues.push({ path: `${ap}.${k}`, message: `"${String(a[k])}" is not a day written YYYY-MM-DD` });
                    if (a['end'] !== undefined && a['days'] !== undefined)
                        issues.push({ path: `${ap}.days`, message: 'give end or days, not both' });
                    if (isDay(a['start']) && isDay(a['end']) && dayOf(a['end']) < dayOf(a['start']))
                        issues.push({ path: `${ap}.end`, message: 'is before start' });
                    if (r['milestone'] === true && (a['end'] !== undefined || a['days'] !== undefined))
                        issues.push({ path: ap, message: 'a milestone is one day: give start only' });
                    if (r['milestone'] !== true && a['end'] === undefined && a['days'] === undefined && !isDay(part['today']))
                        issues.push({ path: ap, message: 'is in progress (no end): give the gantt today' });
                    if (isDay(part['today'])) { // no actual can be after today
                        const today = dayOf(part['today']);
                        if (isDay(a['start']) && dayOf(a['start']) > today)
                            issues.push({ path: `${ap}.start`, message: 'is after today' });
                        else if (isDay(a['end']) && dayOf(a['end']) > today)
                            issues.push({ path: `${ap}.end`, message: 'is after today: leave the end out while it is in progress' });
                        else if (isDay(a['start']) && typeof a['days'] === 'number' && dayOf(a['start']) + a['days'] - 1 > today)
                            issues.push({ path: `${ap}.days`, message: 'ends after today: leave the days out while it is in progress' });
                    }
                }
                if (part['actual'] === true && r['progress'] !== undefined)
                    issues.push({ path: `${at}.rows[${i}].progress`, message: 'a gantt with actual: true shows progress by the actual bar: drop progress' });
                const after = r['after'];
                (Array.isArray(after) ? after : after === undefined ? [] : [after]).forEach((a, j) => mustExist(a, ids, Array.isArray(after) ? `${at}.rows[${i}].after[${j}]` : `${at}.rows[${i}].after`, 'task id', issues));
            });
            for (const k of ['today', 'from', 'to'])
                if (part[k] !== undefined && !isDay(part[k]))
                    issues.push({ path: `${at}.${k}`, message: `"${String(part[k])}" is not a day written YYYY-MM-DD` });
            // the days of a task's actual, for the three-year limit: its start and end, the last day `days` gives, and today for one in progress
            const todayDay = isDay(part['today']) ? dayOf(part['today']) : undefined;
            const actualOf = (t) => {
                const a = t['actual'];
                if (a === null || typeof a !== 'object' || Array.isArray(a))
                    return [];
                const r = a, out = [r['start'], r['end']].filter(isDay).map(v => dayOf(v));
                if (isDay(r['start']) && typeof r['days'] === 'number' && Number.isInteger(r['days']) && r['days'] >= 1)
                    out.push(dayOf(r['start']) + r['days'] - 1);
                else if (isDay(r['start']) && r['end'] === undefined && r['days'] === undefined && t['milestone'] !== true && todayDay !== undefined)
                    out.push(todayDay);
                return out;
            };
            const days = [...tasks.flatMap(t => [t['start'], t['end']]).filter(isDay).map(v => dayOf(v)), ...tasks.flatMap(actualOf)];
            if (days.length && Math.max(...days) - Math.min(...days) > 1100)
                issues.push({ path: `${at}.rows`, message: 'span more than three years: split the plan, or give it in larger steps' });
        },
        build(part) {
            const { rows, ...opts } = withoutType(part);
            return builder(rows, opts);
        },
    };
}
