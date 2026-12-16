// scene.js: the movable panels (doors, windows, drawers) of one scanned room. Metres and degrees; z is up.
//
// Reliable: every position, size and handle location below was measured from a 3D scan of the real room.
// Not reliable: the joints. They were filled in with typical values before anyone operated anything in the room.
//
// panel(id, geometry, joint)
//   geometry.center  middle of the panel when it is closed, [x, y, z]
//   geometry.size    [width, height] of the panel
//   geometry.facing  horizontal direction [x, y] that its front faces; a person using it stands on that side
//   geometry.handle  where its handle is, as an offset from the middle of the panel [to the right, up],
//                    as seen by a person facing the front. Absent when the scan shows no handle.
//   joint            hinged(edge, maxAngle): swings toward the person about a hinge along that edge of the panel.
//                      edge is 'left' | 'right' | 'top' | 'bottom' as seen by a person facing the front; maxAngle in degrees.
//                    sliding(direction, travel): moves without turning.
//                      direction is 'out' (toward the person) | 'left' | 'right' | 'up' | 'down'; travel in metres.
//                    A value you cannot determine may be written as 'unknown'. The simulator keeps such a panel
//                    locked and schedules it to be tried in the real room.
// The simulator reads the array `parts` after running this file.
const parts = [];
const hinged = (edge, maxAngle) => ({ kind: 'hinged', edge, maxAngle });
const sliding = (direction, travel) => ({ kind: 'sliding', direction, travel });
const panel = (id, geometry, joint) => parts.push({ id, ...geometry, joint });

// cabinet_1: cabinet, box centre [0.74, 4.39, 1.32], box edge lengths [1.5, 2.16, 0.04]
panel('cabinet_1/door_1', { center: [0.67, 4.37, 1.83], size: [0.51, 1.01], facing: [0.19, -0.98], handle: [0.22, -0.29] }, hinged('left', 90));
panel('cabinet_1/door_2', { center: [1.17, 4.47, 1.83], size: [0.53, 1.01], facing: [0.19, -0.98], handle: [-0.23, -0.29] }, hinged('left', 90));
panel('cabinet_1/door_3', { center: [0.2, 4.29, 1.09], size: [0.4, 1.69], facing: [0.2, -0.98] }, hinged('left', 90));
panel('cabinet_1/door_4', { center: [0.2, 4.29, 2.15], size: [0.4, 0.36], facing: [0.2, -0.98] }, hinged('left', 90));
panel('cabinet_1/door_5', { center: [0.92, 4.42, 1.09], size: [1.02, 0.4], facing: [0.18, -0.98], handle: [-0.01, 0.16] }, hinged('left', 90));
panel('cabinet_1/door_6', { center: [0.67, 4.38, 0.56], size: [0.52, 0.59], facing: [0.18, -0.98], handle: [0.22, 0.21] }, hinged('left', 90));
panel('cabinet_1/door_7', { center: [1.17, 4.47, 0.64], size: [0.53, 0.42], facing: [0.19, -0.98], handle: [-0.23, 0.13] }, hinged('left', 90));

// cabinet_2: cabinet, box centre [0.94, 2.21, 0.58], box edge lengths [2.31, 0.7, 0.03]
panel('cabinet_2/door_1', { center: [0.79, 3.08, 0.51], size: [0.47, 0.47], facing: [0.98, 0.18], handle: [-0.09, 0.17] }, hinged('left', 90));
panel('cabinet_2/door_2', { center: [0.83, 2.79, 0.5], size: [0.35, 0.47], facing: [0.99, 0.17], handle: [0.14, 0.18] }, hinged('left', 90));
panel('cabinet_2/drawer_1', { center: [0.8, 2.95, 0.82], size: [0.67, 0.12], facing: [0.98, 0.18] }, sliding('out', 0.25));
panel('cabinet_2/door_3', { center: [0.91, 2.39, 0.5], size: [0.41, 0.48], facing: [0.98, 0.19], handle: [-0.17, 0.18] }, hinged('left', 90));
panel('cabinet_2/drawer_2', { center: [0.9, 2.4, 0.82], size: [0.38, 0.13], facing: [0.99, 0.17], handle: [0, 0] }, sliding('out', 0.25));
panel('cabinet_2/drawer_3', { center: [0.97, 1.99, 0.81], size: [0.38, 0.14], facing: [0.98, 0.18], handle: [-0.01, 0.01] }, sliding('out', 0.25));
panel('cabinet_2/door_4', { center: [0.97, 1.99, 0.49], size: [0.42, 0.5], facing: [0.99, 0.17], handle: [0.17, 0.18] }, hinged('left', 90));
panel('cabinet_2/door_5', { center: [1.06, 1.58, 0.5], size: [0.41, 0.48], facing: [0.98, 0.18], handle: [-0.12, 0.17] }, hinged('left', 90));
panel('cabinet_2/door_6', { center: [1.11, 1.27, 0.5], size: [0.38, 0.48], facing: [0.99, 0.12], handle: [0.13, 0.17] }, hinged('left', 90));
panel('cabinet_2/drawer_4', { center: [1.08, 1.43, 0.82], size: [0.69, 0.13], facing: [0.98, 0.18] }, sliding('out', 0.25));

// closet_8: closet, box centre [3.37, 1.32, 1.2], box edge lengths [1.34, 2.09, 0.06]
panel('closet_8/door_1', { center: [3.41, 1.03, 1.15], size: [0.65, 2.01], facing: [0.99, 0.17], handle: [0.03, -0.02] }, hinged('left', 90));

// closet_15: closet, box centre [2.67, 5.3, 1.39], box edge lengths [0.71, 1.74, 0.02]
panel('closet_15/door_1', { center: [2.67, 5.3, 1.39], size: [0.63, 1.64], facing: [0.98, 0.17], handle: [-0.25, 0] }, hinged('left', 90));
