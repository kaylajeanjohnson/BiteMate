const express = require('express');
const cors = require('cors');
const axios = require('axios');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// In-memory store for sessions and matches
// In a real app, this would be in team-db/Turso
const sessions = {};

// Helper to fetch restaurants from Overpass API
async function fetchRestaurants(zipcode) {
  // First, get lat/lon for the zipcode using Nominatim
  try {
    const headers = { 'User-Agent': 'BiteMateApp/1.0 (contact: team@bitemate.example.com)' };
    const geoResponse = await axios.get(`https://nominatim.openstreetmap.org/search?format=json&postalcode=${zipcode}&country=USA`, { headers });
    if (geoResponse.data.length === 0) return [];
    
    const { lat, lon } = geoResponse.data[0];
    const radius = 5000; // 5km

    const query = `
      [out:json][timeout:25];
      (
        node["amenity"="restaurant"](around:${radius},${lat},${lon});
        way["amenity"="restaurant"](around:${radius},${lat},${lon});
        node["amenity"="fast_food"](around:${radius},${lat},${lon});
        way["amenity"="fast_food"](around:${radius},${lat},${lon});
      );
      out body;
      >;
      out skel qt;
    `;

    const overpassUrl = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;
    const response = await axios.get(overpassUrl, { headers });
    
    return response.data.elements
      .filter(e => e.tags && e.tags.name)
      .map(e => ({
        id: e.id,
        name: e.tags.name,
        cuisine: e.tags.cuisine || 'Various',
        address: e.tags['addr:street'] ? `${e.tags['addr:housenumber'] || ''} ${e.tags['addr:street']}`.trim() : 'Address not listed',
        lat: e.lat || (e.center ? e.center.lat : null),
        lon: e.lon || (e.center ? e.center.lon : null)
      }));
  } catch (error) {
    console.error('Error fetching restaurants:', error);
    return [];
  }
}

// Create a new session
app.post('/api/sessions', async (req, res) => {
  const { zipcode } = req.body;
  const sessionId = Math.random().toString(36).substring(2, 8).toUpperCase();
  const restaurants = await fetchRestaurants(zipcode);
  
  sessions[sessionId] = {
    zipcode,
    restaurants,
    users: [],
    swipes: {}, // { userId: { restaurantId: 'like' | 'nope' } }
    matches: []
  };
  
  res.json({ sessionId, restaurantCount: restaurants.length });
});

// Join a session
app.post('/api/sessions/:sessionId/join', (req, res) => {
  const { sessionId } = req.params;
  const { userName } = req.body;
  
  if (!sessions[sessionId]) {
    return res.status(404).json({ error: 'Session not found' });
  }
  
  const userId = Math.random().toString(36).substring(2, 10);
  sessions[sessionId].users.push({ userId, userName });
  sessions[sessionId].swipes[userId] = {};
  
  res.json({ userId, restaurants: sessions[sessionId].restaurants });
});

// Swipe on a restaurant
app.post('/api/sessions/:sessionId/swipe', (req, res) => {
  const { sessionId } = req.params;
  const { userId, restaurantId, direction } = req.body;
  
  const session = sessions[sessionId];
  if (!session) return res.status(404).json({ error: 'Session not found' });
  
  session.swipes[userId][restaurantId] = direction;
  
  // Check for match
  if (direction === 'like') {
    const otherUserIds = Object.keys(session.swipes).filter(id => id !== userId);
    for (const otherId of otherUserIds) {
      if (session.swipes[otherId][restaurantId] === 'like') {
        const restaurant = session.restaurants.find(r => r.id === restaurantId);
        if (restaurant && !session.matches.find(m => m.id === restaurantId)) {
          session.matches.push(restaurant);
          return res.json({ match: restaurant });
        }
      }
    }
  }
  
  res.json({ match: null });
});

// Get matches
app.get('/api/sessions/:sessionId/matches', (req, res) => {
  const { sessionId } = req.params;
  if (!sessions[sessionId]) return res.status(404).json({ error: 'Session not found' });
  res.json({ matches: sessions[sessionId].matches });
});

// Serve frontend in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../frontend/dist')));
  app.get('*path', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/dist/index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});
