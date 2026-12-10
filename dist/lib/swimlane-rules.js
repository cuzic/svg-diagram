import { at } from './finding-rules.js';
import { MAX_LANES_TO_ORDER, bestLaneOrder, laneDistance } from './lane-order.js';
import { must } from './must.js';
import { qualify, scopeOf } from './scope-name.js';
const SIDE_JA = { top: '上', bottom: '下', left: '左', right: '右' };
export function swimlaneFindings(sl, connects) {
    const out = [];
    const n = sl.lanes.length;
    if (n > 6)
        out.push({ ...at(sl), rule: 'swimlane-lanes', severity: 'warn', message: `レーンが ${n} 本ある（6 本までが目安）` });
    for (const end of sl.sharedEnds ?? [])
        out.push({ ...at(sl), rule: 'swimlane-shared-end', severity: 'warn', message: `記号 "${end.split(':')[0]}" の ${SIDE_JA[end.split(':')[1]] ?? ''}（${end.split(':')[1]}）の辺に矢印が 2 本以上着いて重なる（'id:side' で別の辺を書くか、手順の列・行を変える）` });
    const ids = new Map(sl.steps.filter(s => s.id).map((s) => [qualify(scopeOf(sl), s.id), sl.lanes.findIndex(l => l.id === s.lane)]));
    const flows = connects.filter(c => ids.has(c.fromId) && ids.has(c.toId));
    if (!flows.length)
        return out;
    const pairs = flows.map((c) => [ids.get(c.fromId), ids.get(c.toId)]);
    const cur = [...Array(n).keys()];
    const curD = laneDistance(cur, pairs);
    const handOffs = flows.filter(c => ids.get(c.fromId) !== ids.get(c.toId)).length;
    out.push({ ...at(sl), rule: 'swimlane-hand-offs', severity: 'info', message: `引き継ぎ ${handOffs} 件 / 矢印 ${flows.length} 本。レーン間の距離の合計 ${curD}` });
    if (n >= 2 && n <= MAX_LANES_TO_ORDER) {
        // lanes marked {fixed: true} keep their place (e.g. a collecting 'PM' lane at the bottom)
        const best = bestLaneOrder(n, new Set(cur.filter(i => must(sl.lanes[i]).fixed)), pairs);
        const bestD = laneDistance(best, pairs);
        if (bestD < curD)
            out.push({ ...at(sl), rule: 'swimlane-lane-order', severity: 'warn', message: `レーンを「${best.map(i => must(sl.lanes[i]).label.replace(/\n/g, '')).join(' → ')}」の順にすると、レーン間の距離が ${curD} → ${bestD} に減る` });
    }
    return out;
}
export const swimlaneRules = /* @__PURE__ */ Object.freeze({
    'swimlane-lane-order': { doc: 'レーンの並べ替えで、レーンをまたぐ距離を減らせる（swimlane の opts に laneOrder: \'auto\' を渡すと、この順に自動で並べる）', scope: 'band' },
    'swimlane-shared-end': { doc: 'イベント・ゲートウェイの同じ辺に、矢印が 2 本以上着いて重なる（空いた辺に回せなかった。書いた bend、または辺の数より多い矢印）', scope: 'band' },
    'swimlane-lanes': { doc: 'レーンが多い（6 本まで）', scope: 'band' },
    'swimlane-hand-offs': { doc: 'レーンをまたぐ引き継ぎの数（情報）', scope: 'band' },
    'one-story': { doc: '1 つの図に、スイムレーンが複数ある（1 図 1 話）', scope: 'diagram' },
    'bpmn-deprecated': { doc: '`bpmn()` は非推奨。`swimlane()` に `kind` と `cols: \'auto\'` を書く（ADR 0086）', scope: 'band' },
});
