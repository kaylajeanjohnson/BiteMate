const express = require('express');
const cors = require('cors');
const axios = require('axios');
const path = require('path');
const db = require('./db');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Health check for Railway
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Helper to fetch restaurants from Overpass API
async function fetchRestaurants(zipcode) {
  try {
    const headers = { 'User-Agent': 'BiteMateApp/1.0 (contact: team@bitemate.example.com)' };
    const geoResponse = await axios.get(`https://nominatim.openstreetmap.org/search?format=json&postalcode=${zipcode}&country=USA`, { headers });
    if (!geoResponse.data || geoResponse.data.length === 0) return [];
    
    const { lat, lon } = geoResponse.data[0];
    const radius = 5000; // 5km

    const query = `
      [out:json][timeout:25];
      (
        node["amenity"~"restaurant|fast_food"](around:${radius},${lat},${lon});
        way["amenity"~"restaurant|fast_food"](around:${radius},${lat},${lon});
      );
      out body;
      >;
      out skel qt;
    `;

    const overpassUrl = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;
    const response = await axios.get(overpassUrl, { headers });
    
    if (!response.data || !response.data.elements) return [];

    return response.data.elements
      .filter(e => e.tags && e.tags.name)
      .map(e => ({
        id: e.id.toString(),
        name: e.tags.name,
        cuisine: e.tags.cuisine || 'Various',
        address: e.tags['addr:street'] ? `${e.tags['addr:housenumber'] || ''} ${e.tags['addr:street']}`.trim() : 'Address not listed',
        lat: e.lat || (e.center ? e.center.lat : null),
        lon: e.lon || (e.center ? e.center.lon : null)
      }));
  } catch (error) {
    console.error('Error fetching restaurants:', error.message);
    return [];
  }
}

// Create a new session
app.post('/api/sessions', async (req, res) => {
  const { zipcode } = req.body;
  const sessionId = Math.random().toString(36).substring(2, 15);
  const code = Math.random().toString(36).substring(2, 8).toUpperCase();
  
  try {
    const restaurants = await fetchRestaurants(zipcode);
    
    db.createSession(sessionId, code, zipcode);
    db.addRestaurants(sessionId, restaurants);
    
    res.json({ sessionId, code, restaurantCount: restaurants.length });
  } catch (error) {
    console.error('Failed to create session:', error);
    res.status(500).json({ error: 'Failed to create session' });
  }
});

// Join a session
app.post('/api/sessions/:code/join', async (req, res) => {
  const { code } = req.params;
  const { userName } = req.body;
  
  try {
    const session = db.getSessionByCode(code);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    
    const userId = Math.random().toString(36).substring(2, 10);
    db.addParticipant(session.id, userId, userName);
    
    const restaurants = db.getRestaurants(session.id);
    
    res.json({ userId, sessionId: session.id, restaurants });
  } catch (error) {
    console.error('Failed to join session:', error);
    res.status(500).json({ error: 'Failed to join session' });
  }
});

// Swipe on a restaurant
app.post('/api/sessions/:sessionId/swipe', async (req, res) => {
  const { sessionId } = req.params;
  const { userId, restaurantId, direction } = req.body;
  
  try {
    db.addSwipe(sessionId, userId, restaurantId, direction === 'like');
    
    let match = null;
    if (direction === 'like') {
      const isMatch = db.checkMatch(sessionId, restaurantId);
      if (isMatch) {
        const restaurants = db.getRestaurants(sessionId);
        match = restaurants.find(r => r.id === restaurantId);
      }
    }
    
    res.json({ match });
  } catch (error) {
    console.error('Swipe failed:', error);
    res.status(500).json({ error: 'Swipe failed' });
  }
});

// Get matches
app.get('/api/sessions/:sessionId/matches', async (req, res) => {
  const { sessionId } = req.params;
  try {
    const matches = db.getMatches(sessionId);
    res.json({ matches });
  } catch (error) {
    console.error('Failed to fetch matches:', error);
    res.status(500).json({ error: 'Failed to fetch matches' });
  }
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
