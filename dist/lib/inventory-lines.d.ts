import type { LaidOutConnect } from './types/containers.ts';
import type { Arrow, Point } from './types/core.ts';
import type { InventoryItem } from './types/inventory.ts';
export declare function pathItems(points: Point[], arrow: Arrow | undefined, owner: string): InventoryItem[];
export declare function connectorInventory(connects: readonly LaidOutConnect[], labelSize?: number): InventoryItem[];
/** After the retouch pass switches a line (ADR 0088 U4): drop the stale connector items and append fresh ones. Band items keep their places; only the connector tail is rebuilt. */
export declare function refreshConnectorItems(items: readonly InventoryItem[], connects: readonly LaidOutConnect[], labelSize?: number): InventoryItem[];
