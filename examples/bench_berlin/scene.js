// Hand-authored Berlin baseline. Coordinates follow the normalized COLMAP pack.
export function describe(THREE, ctx) {
  const objects = [];
  const materials = new Map();
  function material(name) {
    if (!materials.has(name)) {
      const overrides = name === 'window'
        ? { emissive: '#ecebd8', emissiveIntensity: 0.52 }
        : name === 'ceiling' ? { emissive: '#e1dbc9', emissiveIntensity: 0.26 } : {};
      materials.set(name, ctx.material(name, overrides));
    }
    return materials.get(name);
  }
  function mesh(group, name, w, h, d, x, y, z, yaw = 0) {
    const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(name));
    part.position.set(x, y, z);
    part.rotation.y = yaw;
    group.add(part);
    return part;
  }
  function assembly(id, kind = 'static', position = [0, 0, 0], yaw = 0, properties = {}) {
    const group = new THREE.Group();
    group.position.set(...position);
    group.rotation.y = yaw;
    objects.push({ id, kind, object3D: group, ...properties });
    return group;
  }
  function slab(id, materialName, w, h, d, x, y, z) {
    return mesh(assembly(id), materialName, w, h, d, x, y, z);
  }
  function hinged(id, centre, { width, height, depth, finish, yaw, edge, limit, mass, direction = 1, handle = true, frame = false }) {
    // Rotation is applied to the full leaf, including its handle or glazing.
    const offset = new THREE.Vector3(edge * width / 2, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const pivot = new THREE.Vector3(...centre).add(offset).toArray();
    const group = assembly(id, 'movable', centre, yaw, {
      mass_kg: mass,
      interaction: { grab: 'hinge', axis: [0, direction, 0], pivot, limit },
    });
    mesh(group, finish, width, height, depth, 0, 0, 0);
    if (frame) {
      for (const x of [-width / 2 + 0.032, width / 2 - 0.032]) {
        mesh(group, 'paint', 0.064, height, depth + 0.018, x, 0, 0);
      }
      for (const y of [-height / 2 + 0.03, height / 2 - 0.03]) {
        mesh(group, 'paint', width - 0.125, 0.06, depth + 0.018, 0, y, 0);
      }
    }
    if (handle) {
      mesh(group, 'metal', frame ? 0.018 : 0.05, frame ? 0.11 : 0.025, 0.032,
        -edge * (width / 2 - 0.055), -0.025, depth / 2 + 0.013);
    }
  }

  const floor = assembly('floor');
  mesh(floor, 'parquet', 6.68, 0.15, 5.24, -0.54, -0.077, 1.16);
  // Shallow surface strips suggest the photographed parquet, over a single floor.
  const pattern = assembly('parquet_surface');
  for (let row = 0; row < 37; row++) {
    for (let column = 0; column < 11; column++) {
      const x = -3.53 + column * 0.595 + (row % 2 ? 0.14 : 0);
      const z = -1.30 + row * 0.135;
      mesh(pattern, ['parquet', 'parquet_light', 'parquet_dark'][(row + column * 2) % 3],
        0.48, 0.002, 0.096, x, -0.001, z, (column % 2 ? 1 : -1) * Math.PI / 4);
    }
  }
  slab('tv_wall', 'plaster', 0.15, 3.12, 5.22, -3.91, 1.56, 1.17);
  slab('picture_wall', 'plaster', 6.78, 3.12, 0.14, -0.55, 1.56, -1.50);
  slab('storage_wall', 'plaster', 5.66, 3.12, 0.14, 0.135, 1.56, 3.81);
  const doorFrame = assembly('door_frame');
  mesh(doorFrame, 'plaster', 1.09, 0.84, 0.14, -3.24, 2.7, 3.81);
  mesh(doorFrame, 'paint', 0.13, 2.28, 0.12, -3.77, 1.14, 3.775);
  mesh(doorFrame, 'paint', 0.065, 2.28, 0.12, -2.7275, 1.14, 3.775);
  slab('hallway_backdrop', 'sideboard', 1.08, 2.30, 0.12, -3.42, 1.15, 4.25);
  slab('ceiling', 'ceiling', 6.82, 0.13, 5.32, -0.55, 3.18, 1.16);

  const cabinet = assembly('wall_cabinet');
  const bayWidth = 0.82;
  const fronts = ['walnut_dark', 'walnut_light', 'walnut', 'walnut_dark', 'walnut', 'walnut_light', 'walnut'];
  function cabinetDoors(x, y, height, finish, paired, width) {
    const doorWidth = paired ? width / 2 - 0.035 : width - 0.05;
    const offsets = paired ? [-width / 4 + 0.01, width / 4 - 0.01] : [0];
    for (const offset of offsets) {
      mesh(cabinet, finish, doorWidth, height, 0.033, x + offset, y, 3.333);
      const handleX = x + (paired ? Math.sign(offset) * 0.048 : -width / 2 + 0.10);
      mesh(cabinet, 'metal', 0.018, 0.018, 0.026, handleX, y, 3.308);
    }
  }
  for (let bay = 0; bay < fronts.length; bay++) {
    const width = bay === fronts.length - 1 ? 0.50 : bayWidth;
    const right = 2.70 - bay * bayWidth;
    const x = right - width / 2;
    const finish = fronts[bay];
    mesh(cabinet, 'paint', width, 2.49, 0.06, x, 1.27, 3.71);
    mesh(cabinet, 'paint', 0.032, 2.49, 0.43, right - 0.005, 1.27, 3.52);
    for (const y of [0.055, 0.64, 1.37, 2.00, 2.48]) {
      mesh(cabinet, 'paint', width - 0.03, 0.025, 0.38, x, y, 3.52);
    }
    cabinetDoors(x, 2.24, 0.43, finish, bay > 0, width);
    if (bay !== 0 && bay !== 5) cabinetDoors(x, 1.68, 0.56, finish, true, width);
    if ([0, 1, 4, 6].includes(bay)) cabinetDoors(x, 1.00, 0.67, finish, bay !== 0, width);
    if (bay === 2 || bay === 3) {
      mesh(cabinet, 'black', 0.33, 0.41, 0.031, x + 0.11, 0.867, 3.51, -0.15);
      mesh(cabinet, 'paper', 0.26, 0.34, 0.014, x + 0.11, 0.867, 3.49, -0.15);
    }
    for (const y of [0.19, 0.39]) {
      mesh(cabinet, finish, width - 0.05, 0.18, 0.033, x, y, 3.333);
      mesh(cabinet, 'metal', 0.065, 0.012, 0.017, x, y, 3.312);
    }
  }
  mesh(cabinet, 'paint', 0.032, 2.49, 0.43, 2.70 - 6 * bayWidth - 0.50, 1.27, 3.52);
  hinged('wall_cabinet_middle_door', [2.28, 1.68, 3.333], {
    width: 0.73, height: 0.56, depth: 0.036, finish: 'walnut',
    yaw: Math.PI, edge: -1, direction: -1, limit: [0, 1.51], mass: 4,
  });

  const console = assembly('tv_console_body', 'static', [-3.63, 0, 0.64], Math.PI / 2);
  mesh(console, 'walnut_dark', 2.15, 0.055, 0.48, 0, 0.20, 0);
  mesh(console, 'walnut_dark', 2.15, 0.065, 0.50, 0, 0.77, 0);
  mesh(console, 'walnut', 2.12, 0.54, 0.045, 0, 0.49, -0.22);
  for (const x of [-1.045, 1.045, -0.34, 0.36]) mesh(console, 'walnut', 0.035, 0.52, 0.38, x, 0.49, 0);
  for (const x of [-0.91, 0.91]) {
    for (const z of [-0.15, 0.15]) mesh(console, 'black', 0.035, 0.19, 0.035, x, 0.095, z);
  }
  for (const [x, y, width] of [[0, 0.34, 0.67], [0, 0.59, 0.67], [0.70, 0.48, 0.63]]) {
    mesh(console, 'walnut', width, x ? 0.51 : 0.24, 0.034, x, y, 0.23);
  }
  hinged('tv_console_left_door', [-3.378, 0.49, 1.34], {
    width: 0.635, height: 0.49, depth: 0.044, finish: 'walnut',
    yaw: Math.PI / 2, edge: -1, direction: -1, limit: [0, 1.48], mass: 3, handle: false,
  });
  slab('television', 'screen', 0.062, 0.74, 1.34, -3.81, 1.54, 0.77);
  const electronics = assembly('electronics');
  for (const [z, width, height] of [[0.02, 0.5, 0.14], [0.62, 0.39, 0.06], [1.18, 0.36, 0.10]]) {
    mesh(electronics, 'black', 0.32, height, width, -3.57, 0.80 + height / 2, z);
  }
  mesh(electronics, 'walnut_dark', 0.037, 0.59, 0.76, -3.73, 0.44, 2.18);
  mesh(electronics, 'paper', 0.018, 0.51, 0.67, -3.70, 0.44, 2.18);
  mesh(electronics, 'black', 0.18, 0.39, 0.13, -3.53, 0.26, 1.82);

  const sideboard = assembly('sideboard_body', 'static', [1.24, 0, -1.20]);
  mesh(sideboard, 'sideboard', 1.46, 0.045, 0.42, 0, 0.78, 0);
  mesh(sideboard, 'sideboard', 1.45, 0.04, 0.40, 0, 0.17, 0);
  for (const x of [-0.70, 0, 0.70]) mesh(sideboard, 'sideboard', 0.04, 0.56, 0.35, x, 0.47, 0);
  mesh(sideboard, 'sideboard', 0.70, 0.54, 0.03, -0.36, 0.47, 0.18);
  mesh(sideboard, 'sideboard', 1.42, 0.54, 0.03, 0, 0.47, -0.19);
  for (const x of [-0.62, 0.62]) {
    for (const z of [-0.15, 0.15]) mesh(sideboard, 'sideboard', 0.05, 0.17, 0.045, x, 0.085, z);
  }
  hinged('sideboard_right_door', [1.59, 0.47, -1.005], {
    width: 0.68, height: 0.55, depth: 0.035, finish: 'sideboard',
    yaw: 0, edge: 1, limit: [0, 1.48], mass: 3,
  });
  hinged('living_room_door', [-3.672, 1.12, 3.24], {
    width: 0.88, height: 2.16, depth: 0.049, finish: 'paint',
    yaw: Math.PI / 2, edge: -1, direction: -1, limit: [0, Math.PI / 2], mass: 18,
  });

  const windowWall = assembly('window_wall');
  for (const [y, height] of [[0.42, 0.84], [2.95, 0.34]]) {
    mesh(windowWall, 'plaster', 0.14, height, 5.22, 2.86, y, 1.17);
  }
  for (const [z, width] of [[-1.28, 0.36], [0.47, 0.44], [3.11, 1.30]]) {
    mesh(windowWall, 'plaster', 0.14, 2.00, width, 2.86, 1.84, z);
  }
  const windows = assembly('window_frames');
  for (const [low, high, active] of [[-1.10, 0.25, false], [0.69, 2.46, true]]) {
    const centre = (high + low) / 2;
    const width = high - low;
    for (const z of [low, centre, high]) mesh(windows, 'paint', 0.11, 1.99, 0.068, 2.994, 1.83, z);
    for (const y of [0.84, 2.10, 2.83]) mesh(windows, 'paint', 0.14, 0.064, width, 2.994, y, centre);
    mesh(windows, 'window', 0.038, 0.66, width - 0.08, 3.01, 2.465, centre);
    const panelWidth = active ? width / 2 - 0.055 : width - 0.08;
    mesh(windows, 'window', 0.038, 1.18, panelWidth, 3.01, 1.47, active ? (low + centre) / 2 : centre);
    mesh(windows, 'paint', 0.29, 0.045, width + 0.24, 2.74, 0.822, centre);
    mesh(windows, 'paint', 0.12, 0.52, width - 0.10, 2.65, 0.46, centre);
    for (let i = 0; i < 13; i++) {
      mesh(windows, 'paint', 0.024, 0.47, 0.019, 2.577, 0.46, low + (i + 1) * width / 14);
    }
  }
  hinged('dining_right_lower_window_sash', [2.996, 1.47, 2.017], {
    // The sash fits between the static mullions without overlapping them at rest.
    width: 0.745, height: 1.17, depth: 0.036, finish: 'window',
    yaw: -Math.PI / 2, edge: 1, limit: [0, 1.26], mass: 7, frame: true,
  });
  const curtains = assembly('curtains');
  for (const [x, z] of [[2.54, -1.08], [2.54, 0.16], [2.54, 0.77], [2.38, 2.27]]) {
    for (let i = 0; i < 5; i++) {
      mesh(curtains, 'olive', 0.06, 2.87, 0.069, x + (i % 2) * 0.029, 1.54, z + i * 0.047);
    }
  }
  const rack = assembly('drying_rack', 'movable', [1.14, 0, 2.75], 0.05, { mass_kg: 4 });
  for (const z of [-0.28, 0.27]) {
    mesh(rack, 'metal', 1.65, 0.028, 0.031, 0, 0.93, z);
    for (const x of [-0.67, 0.67]) mesh(rack, 'metal', 0.026, 0.92, 0.023, x, 0.46, z);
  }
  for (const [x, z, finish, h] of [[-0.50, -0.28, 'black', 0.61], [0.02, -0.28, 'black', 0.68], [0.57, 0.28, 'burgundy', 0.73]]) {
    mesh(rack, finish, 0.46, h, 0.023, x, 0.93 - h / 2, z);
  }

  slab('rug', 'rug', 2.78, 0.008, 2.71, -1.45, 0.009, 0.87);
  const sofa = assembly('sofa', 'movable', [0.10, 0, 0.94], 0, { mass_kg: 55 });
  mesh(sofa, 'sofa', 0.92, 0.36, 2.66, 0, 0.32, 0);
  mesh(sofa, 'sofa', 0.24, 0.57, 2.66, 0.36, 0.62, 0);
  for (const z of [-0.87, 0, 0.87]) mesh(sofa, 'sofa', 0.71, 0.14, 0.82, -0.095, 0.53, z);
  for (const z of [-1.24, 1.24]) mesh(sofa, 'sofa', 0.95, 0.31, 0.19, -0.015, 0.60, z);
  mesh(sofa, 'sofa', 1.43, 0.45, 0.75, -0.58, 0.27, 0.98);
  mesh(sofa, 'fabric', 0.51, 0.09, 0.46, 0.22, 0.92, -0.85, -0.17);
  mesh(sofa, 'burgundy', 0.23, 0.35, 0.39, 0.05, 0.70, 0.70, 0.23);

  const dining = assembly('dining_table', 'movable', [1.66, 0, 0.75], 0, { mass_kg: 24 });
  mesh(dining, 'sideboard', 0.95, 0.07, 2.08, 0, 0.80, 0);
  for (const x of [-0.40, 0.40]) {
    for (const z of [-0.93, 0.93]) mesh(dining, 'sideboard', 0.055, 0.77, 0.055, x, 0.385, z);
  }
  function chair(id, x, z, yaw, upholstered) {
    const group = assembly(id, 'movable', [x, 0, z], yaw, { mass_kg: 7 });
    const finish = upholstered ? 'sofa' : 'sideboard';
    mesh(group, finish, 0.49, 0.10, 0.48, 0, 0.45, 0);
    mesh(group, finish, 0.48, 0.49, 0.075, 0, 0.70, -0.22, 0);
    for (const dx of [-0.21, 0.21]) {
      for (const dz of [-0.21, 0.21]) mesh(group, 'walnut', 0.044, 0.43, 0.044, dx, 0.215, dz);
    }
  }
  chair('dining_chair_1', 0.90, 0.19, Math.PI / 2, false);
  chair('dining_chair_2', 0.93, 1.18, Math.PI / 2, false);
  chair('dining_chair_3', 2.32, 0.15, -Math.PI / 2, false);
  chair('dining_chair_4', 2.27, 1.19, -Math.PI / 2, false);
  chair('living_chair_1', -2.52, -0.83, -0.18, true);
  chair('living_chair_2', -1.63, -0.79, -0.48, true);

  const coffee = assembly('coffee_table', 'movable', [-1.69, 0, 0.73], 0, { mass_kg: 12 });
  mesh(coffee, 'walnut_dark', 0.66, 0.07, 1.07, 0, 0.43, 0);
  for (const x of [-0.27, 0.27]) {
    for (const z of [-0.45, 0.45]) mesh(coffee, 'walnut_dark', 0.046, 0.4, 0.046, x, 0.2, z);
  }
  mesh(coffee, 'paper', 0.24, 0.047, 0.31, 0.10, 0.488, 0.17, 0.15);

  const wallObjects = assembly('wall_decor');
  for (const [x, y, w, h] of [[-2.96, 1.78, 0.53, 0.62], [-1.93, 1.77, 0.42, 0.57]]) {
    mesh(wallObjects, 'black', w, h, 0.049, x, y, -1.39);
    mesh(wallObjects, 'burgundy', w - 0.07, h - 0.07, 0.015, x, y, -1.358);
  }
  for (const [x, colour] of [[-0.76, 'black'], [-0.27, 'ochre']]) {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.20, 14, 10), material(colour));
    body.position.set(x, 1.20, -1.35);
    body.scale.set(0.82, 1.22, 0.22);
    wallObjects.add(body);
    mesh(wallObjects, 'walnut', 0.047, 0.36, 0.048, x, 1.52, -1.34);
  }
  for (const y of [1.47, 1.78, 2.08]) {
    mesh(wallObjects, 'sideboard', 0.90, 0.043, 0.22, 1.35, y, -1.30);
    mesh(wallObjects, 'paper', 0.22, 0.23, 0.05, 1.08, y + 0.12, -1.28);
    mesh(wallObjects, 'black', 0.19, 0.17, 0.05, 1.53, y + 0.105, -1.28);
  }
  const smallDecor = assembly('plants_and_papers');
  for (const [x, y, z] of [[1.75, 0.84, -1.24], [1.23, 0.84, -1.25], [1.73, 0.88, 1.32]]) {
    mesh(smallDecor, 'terra', 0.13, 0.13, 0.13, x, y, z);
    for (let i = 0; i < 4; i++) {
      mesh(smallDecor, 'plant', 0.10, 0.18, 0.035, x + (i - 1.5) * 0.039, y + 0.135, z, i * 1.4);
    }
  }
  mesh(smallDecor, 'paper', 0.28, 0.043, 0.34, 1.05, 0.805, -1.17, -0.06);
  const pendant = assembly('dining_pendant');
  mesh(pendant, 'black', 0.012, 0.90, 0.012, 1.69, 2.67, 0.68);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.21, 0.24, 20), material('paint'));
  shade.position.set(1.69, 2.14, 0.68);
  pendant.add(shade);

  return objects;
}

export function environment(THREE) {
  const ambient = new THREE.HemisphereLight(0xfff3e3, 0x7a6f5f, 1.9);
  const daylight = new THREE.DirectionalLight(0xfff1d7, 1.35);
  daylight.position.set(4, 4.2, 0.9);
  const fill = new THREE.DirectionalLight(0xf6f1e9, 0.40);
  fill.position.set(-3, 3.5, -3);
  return { background: '#dbd3c3', lights: [ambient, daylight, fill] };
}
