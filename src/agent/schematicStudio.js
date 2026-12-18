const { SpatialConstraintSolver } = require('./solver');

const solver = new SpatialConstraintSolver();
const roomTypes = new Set(['living', 'kitchen', 'dining', 'bedroom', 'office', 'bathroom', 'corridor', 'balcony']);
const minimumSharedWall = 0.9;

function inputError(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function compareSchemes({ rooms, relationships = [] }) {
  if (!Array.isArray(rooms) || rooms.length < 2 || rooms.length > 8) {
    throw inputError('Add between two and eight spaces.');
  }
  const ids = new Set();
  const program = rooms.map(room => {
    const { id, name, type, width, length } = room || {};
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,24}$/.test(id) || ids.has(id)) {
      throw inputError('Each space needs a unique ID.');
    }
    if (typeof name !== 'string' || !name.trim() || name.length > 40 || !roomTypes.has(type)) {
      throw inputError('Each space needs a name and a room type.');
    }
    if (![width, length].every(n => Number.isFinite(n) && n >= 2.4 && n <= 11)) {
      throw inputError('Space dimensions must be between 2.4 and 11 metres.');
    }
    ids.add(id);
    return { id, name: name.trim(), type, width, length };
  });

  if (!Array.isArray(relationships) || relationships.length > 28) {
    throw inputError('Add up to 28 room relationships.');
  }
  const requestedPairs = new Set();
  const graph = { attractions: [], repulsions: [] };
  for (const relationship of relationships) {
    const { sourceId, targetId, kind } = relationship || {};
    if (!ids.has(sourceId) || !ids.has(targetId) || sourceId === targetId || !['adjacent', 'separate'].includes(kind)) {
      throw inputError('A relationship needs two different spaces and a valid preference.');
    }
    const pair = [sourceId, targetId].sort().join(':');
    if (requestedPairs.has(pair)) throw inputError('Use one preference per pair of spaces.');
    requestedPairs.add(pair);
    graph[kind === 'adjacent' ? 'attractions' : 'repulsions'].push({ sourceId, targetId, weight: 2 });
  }

  return [
    { id: 'relationships', title: 'Relationships first', graph },
    { id: 'compact', title: 'Compact envelope', graph: { attractions: [], repulsions: [] } }
  ].map(({ id, title, graph }) => {
    const { rooms, adjacencies, metrics } = solver.solve(program, {
      bubbleGraph: graph, saIterations: 110, preserveRoomDimensions: true, compactnessOnly: id === 'compact'
    });
    const checks = relationships.map(({ sourceId, targetId, kind }) => {
      const edge = adjacencies.find(({ roomAId, roomBId }) =>
        (roomAId === sourceId && roomBId === targetId) || (roomAId === targetId && roomBId === sourceId));
      const sharedWall = edge?.sharedLength ?? 0;
      const adjacent = sharedWall >= minimumSharedWall;
      return { sourceId, targetId, kind, sharedWall, met: kind === 'adjacent' ? adjacent : sharedWall === 0 };
    });
    return {
      id, title, rooms, checks,
      roomArea: metrics.totalNetAreaSqM,
      envelopeArea: metrics.grossEnvelopeSqM,
      compactness: metrics.compactnessRatio
    };
  });
}

module.exports = { compareSchemes };
