const { spawnSync } = require('child_process');

// In-memory fallback for when team-db CLI isn't available (e.g. Railway)
const memoryStore = {
  sessions: {},
  restaurants: {},
  participants: {},
  swipes: {},
  matchCache: {}
};

function hasTeamDb() {
  try {
    const result = spawnSync('which', ['team-db'], { encoding: 'utf8' });
    return result.status === 0;
  } catch {
    return false;
  }
}

const USE_TEAM_DB = hasTeamDb();

function log(...args) {
  if (process.env.NODE_ENV !== 'production' || process.env.DEBUG) {
    console.log('[DB]', ...args);
  }
}

function runSql(sql) {
  if (!USE_TEAM_DB) return null; // Will use in-memory fallback

  const result = spawnSync('team-db', [sql], { encoding: 'utf8' });

  if (result.error) {
    log('Spawn error:', result.error.message);
    return null;
  }

  const output = result.stdout.trim();
  if (!output) {
    if (result.stderr) log('SQL Stderr:', result.stderr);
    return null;
  }

  try {
    return JSON.parse(output);
  } catch (e) {
    log('Failed to parse JSON output:', output);
    return null;
  }
}

// ── In-memory fallback implementations ──

function memCreateSession(id, code, zipcode) {
  memoryStore.sessions[id] = { id, code: code.toUpperCase(), zipcode, status: 'active', created_at: new Date().toISOString() };
  memoryStore.restaurants[id] = [];
  memoryStore.participants[id] = [];
  memoryStore.swipes[id] = {};
  memoryStore.matchCache[id] = [];
}

function memGetSessionByCode(code) {
  const upper = code.toUpperCase();
  return Object.values(memoryStore.sessions).find(s => s.code === upper) || null;
}

function memGetSessionById(id) {
  return memoryStore.sessions[id] || null;
}

function memAddRestaurants(sessionId, restaurants) {
  memoryStore.restaurants[sessionId] = restaurants.map(r => ({
    id: String(r.id),
    name: r.name || 'Unknown',
    cuisine: r.cuisine || 'Various',
    address: r.address || 'No address',
    lat: r.lat || 0,
    lon: r.lon || 0
  }));
}

function memGetRestaurants(sessionId) {
  return memoryStore.restaurants[sessionId] || [];
}

function memAddParticipant(sessionId, userToken, userName) {
  memoryStore.participants[sessionId].push({
    session_id: sessionId,
    user_token: userToken,
    user_name: userName || 'Anonymous',
    created_at: new Date().toISOString()
  });
}

function memAddSwipe(sessionId, userToken, restaurantId, liked) {
  if (!memoryStore.swipes[sessionId]) memoryStore.swipes[sessionId] = {};
  memoryStore.swipes[sessionId][`${userToken}_${restaurantId}`] = {
    user_token: userToken,
    osm_node_id: String(restaurantId),
    liked: liked ? 1 : 0
  };
}

function memCheckMatch(sessionId, restaurantId) {
  const swipes = memoryStore.swipes[sessionId] || {};
  const rid = String(restaurantId);
  const usersWhoLiked = new Set();
  
  Object.values(swipes).forEach(s => {
    if (s.osm_node_id === rid && s.liked === 1) {
      usersWhoLiked.add(s.user_token);
    }
  });

  if (usersWhoLiked.size >= 2) {
    const restaurant = memoryStore.restaurants[sessionId]?.find(r => r.id === rid);
    if (restaurant && !memoryStore.matchCache[sessionId].find(m => m.id === rid)) {
      memoryStore.matchCache[sessionId].push(restaurant);
    }
    return true;
  }
  return false;
}

function memGetMatches(sessionId) {
  return memoryStore.matchCache[sessionId] || [];
}

// ── Exported API ──

module.exports = {
  createSession: (id, code, zipcode) => {
    if (USE_TEAM_DB) {
      runSql(`INSERT INTO sessions (id, code, zipcode) VALUES ('${id}', '${code}', '${zipcode}')`);
    }
    memCreateSession(id, code, zipcode);
    log(`Session created: ${id} (code: ${code}, zip: ${zipcode})${USE_TEAM_DB ? ' [persisted]' : ' [memory]'}`);
  },

  getSessionByCode: (code) => {
    const dbRes = USE_TEAM_DB ? runSql(`SELECT * FROM sessions WHERE code = '${code.toUpperCase()}'`) : null;
    return dbRes && dbRes.length > 0 ? dbRes[0] : memGetSessionByCode(code);
  },

  getSessionById: (id) => {
    const dbRes = USE_TEAM_DB ? runSql(`SELECT * FROM sessions WHERE id = '${id}'`) : null;
    return dbRes && dbRes.length > 0 ? dbRes[0] : memGetSessionById(id);
  },

  addRestaurants: (sessionId, restaurants) => {
    if (USE_TEAM_DB && restaurants && restaurants.length > 0) {
      const batchSize = 25;
      for (let i = 0; i < restaurants.length; i += batchSize) {
        const batch = restaurants.slice(i, i + batchSize);
        const values = batch.map(r => {
          const name = (r.name || 'Unknown').replace(/'/g, "''");
          const cuisine = (r.cuisine || 'Various').replace(/'/g, "''");
          const address = (r.address || 'No address').replace(/'/g, "''");
          return `('${sessionId}', '${r.id}', '${name}', '${cuisine}', '${address}', ${r.lat || 0}, ${r.lon || 0})`;
        }).join(',');
        runSql(`INSERT INTO session_restaurants (session_id, osm_node_id, name, cuisine, address, lat, lon) VALUES ${values}`);
      }
    }
    memAddRestaurants(sessionId, restaurants);
  },

  getRestaurants: (sessionId) => {
    if (USE_TEAM_DB) {
      const res = runSql(`SELECT osm_node_id as id, name, cuisine, address, lat, lon FROM session_restaurants WHERE session_id = '${sessionId}'`);
      if (res && res.length > 0) return res;
    }
    return memGetRestaurants(sessionId);
  },

  addParticipant: (sessionId, userToken, userName) => {
    if (USE_TEAM_DB) {
      const name = (userName || 'Anonymous').replace(/'/g, "''");
      runSql(`INSERT INTO session_participants (session_id, user_token, user_name) VALUES ('${sessionId}', '${userToken}', '${name}')`);
    }
    memAddParticipant(sessionId, userToken, userName);
  },

  addSwipe: (sessionId, userToken, restaurantId, liked) => {
    if (USE_TEAM_DB) {
      runSql(`INSERT OR REPLACE INTO swipes (session_id, user_token, osm_node_id, liked) VALUES ('${sessionId}', '${userToken}', '${restaurantId}', ${liked ? 1 : 0})`);
    }
    memAddSwipe(sessionId, userToken, restaurantId, liked);
  },

  checkMatch: (sessionId, restaurantId) => {
    if (USE_TEAM_DB) {
      const res = runSql(`SELECT COUNT(DISTINCT user_token) as count FROM swipes WHERE session_id = '${sessionId}' AND osm_node_id = '${restaurantId}' AND liked = 1`);
      if (res && res[0] && res[0].count >= 2) {
        runSql(`INSERT OR IGNORE INTO matches (session_id, osm_node_id) VALUES ('${sessionId}', '${restaurantId}')`);
        return true;
      }
    }
    return memCheckMatch(sessionId, restaurantId);
  },

  getMatches: (sessionId) => {
    if (USE_TEAM_DB) {
      const res = runSql(`
        SELECT r.osm_node_id as id, r.name, r.cuisine, r.address, r.lat, r.lon 
        FROM matches m
        JOIN session_restaurants r ON m.session_id = r.session_id AND m.osm_node_id = r.osm_node_id
        WHERE m.session_id = '${sessionId}'
      `);
      if (res && res.length > 0) return res;
    }
    return memGetMatches(sessionId);
  }
};