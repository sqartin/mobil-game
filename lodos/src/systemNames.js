// Canonical system order (init order = update order). Shared by systems.js and the harness boot.
export const SYSTEM_NAMES = Object.freeze([
  'input', 'audio', 'physics', 'world', 'sky', 'fx', 'markers', 'vehicles', 'aircraft', 'characters', 'combat', 'pickups',
  'player', 'aiDrivers', 'traffic', 'peds', 'npcs', 'wanted', 'police', 'military', 'missions', 'activities', 'casino', 'salon', 'dating', 'modShop', 'property', 'jobs', 'races', 'stadium', 'fitness', 'gym', 'fights', 'streetRaces', 'kahvehane', 'gear', 'tankGun', 'robbery',
  'cameraRig', 'lod', 'culling', 'ui', 'postfx', 'flow', 'store', 'devmenu', 'debug',
]);
