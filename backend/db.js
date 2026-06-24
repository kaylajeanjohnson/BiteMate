const { spawnSync } = require('child_process');

function runSql(sql) {
  const result = spawnSync('team-db', [sql], { encoding: 'utf8' });
  
  if (result.error) {
    console.error('Spawn error:', result.error);
    return null;
  }
  
  const output = result.stdout.trim();
  if (!output) {
    if (result.stderr) console.error('SQL Stderr:', result.stderr);
    return null;
  }

  try {
    return JSON.parse(output);
  } catch (e) {
    console.error('Failed to parse JSON output:', output);
    return null;
  }
}

module.exports = {
  createSession: (id, code, zipcode) => {
    runSql(`INSERT INTO sessions (id, code, zipcode) VALUES ('${id}', '${code}', '${zipcode}')`);
  },
  
  getSessionByCode: (code) => {
    const res = runSql(`SELECT * FROM sessions WHERE code = '${code.toUpperCase()}'`);
    return res && res.length > 0 ? res[0] : null;
  },
  
  getSessionById: (id) => {
    const res = runSql(`SELECT * FROM sessions WHERE id = '${id}'`);
    return res && res.length > 0 ? res[0] : null;
  },
  
  addRestaurants: (sessionId, restaurants) => {
    if (!restaurants || restaurants.length === 0) return;
    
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
  },
  
  getRestaurants: (sessionId) => {
    const res = runSql(`SELECT osm_node_id as id, name, cuisine, address, lat, lon FROM session_restaurants WHERE session_id = '${sessionId}'`);
    return res || [];
  },
  
  addParticipant: (sessionId, userToken, userName) => {
    const name = (userName || 'Anonymous').replace(/'/g, "''");
    runSql(`INSERT INTO session_participants (session_id, user_token, user_name) VALUES ('${sessionId}', '${userToken}', '${name}')`);
  },
  
  addSwipe: (sessionId, userToken, restaurantId, liked) => {
    runSql(`INSERT OR REPLACE INTO swipes (session_id, user_token, osm_node_id, liked) VALUES ('${sessionId}', '${userToken}', '${restaurantId}', ${liked ? 1 : 0})`);
  },
  
  checkMatch: (sessionId, restaurantId) => {
    const res = runSql(`SELECT COUNT(DISTINCT user_token) as count FROM swipes WHERE session_id = '${sessionId}' AND osm_node_id = '${restaurantId}' AND liked = 1`);
    if (res && res[0] && res[0].count >= 2) {
      runSql(`INSERT OR IGNORE INTO matches (session_id, osm_node_id) VALUES ('${sessionId}', '${restaurantId}')`);
      return true;
    }
    return false;
  },
  
  getMatches: (sessionId) => {
    const res = runSql(`
      SELECT r.osm_node_id as id, r.name, r.cuisine, r.address, r.lat, r.lon 
      FROM matches m
      JOIN session_restaurants r ON m.session_id = r.session_id AND m.osm_node_id = r.osm_node_id
      WHERE m.session_id = '${sessionId}'
    `);
    return res || [];
  }
};
