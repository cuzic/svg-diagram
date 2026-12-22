import {discussionExample} from './discussion-map.ts';

// The same meeting at a phone's width: the graph does not fit 420px, so the map is drawn as an indented tree (ADR 0107).
export default () => discussionExample(420);
