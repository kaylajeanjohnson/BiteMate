import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, MapPin, Loader2, Sparkles, LogOut } from 'lucide-react';
import SwipeCard from './components/SwipeCard';

const API_BASE = ''; // Using relative URLs since it's same origin on 3000

function App() {
  const [zipcode, setZipcode] = useState('');
  const [userName, setUserName] = useState('');
  const [sessionId, setSessionId] = useState(localStorage.getItem('sessionId') || '');
  const [displayCode, setDisplayCode] = useState(localStorage.getItem('displayCode') || '');
  const [userId, setUserId] = useState(localStorage.getItem('userId') || '');
  const [restaurants, setRestaurants] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [matches, setMatches] = useState([]);
  const [showMatch, setShowMatch] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Auto-join if session info exists
  useEffect(() => {
    if (sessionId && userId) {
      fetchMatches();
      // We don't have a good way to resume restaurant list without joining again 
      // or storing it in session. For MVP, if they refresh, they might need to re-join or we fetch session data.
    }
  }, []);

  const createSession = async () => {
    if (!zipcode || zipcode.length < 5) {
      setError('Please enter a valid zipcode');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await axios.post(`${API_BASE}/api/sessions`, { zipcode });
      // The display code is what we show to others, but we join using it
      await joinSession(res.data.code);
    } catch (err) {
      setError('Failed to create session. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const joinSession = async (codeToJoin = sessionId) => {
    if (!userName) {
      setError('Please enter your name');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await axios.post(`${API_BASE}/api/sessions/${codeToJoin.toUpperCase()}/join`, { userName });
      setUserId(res.data.userId);
      setRestaurants(res.data.restaurants);
      setSessionId(res.data.sessionId); // Internal UUID
      setDisplayCode(codeToJoin.toUpperCase());
      localStorage.setItem('userId', res.data.userId);
      localStorage.setItem('sessionId', res.data.sessionId);
      localStorage.setItem('displayCode', codeToJoin.toUpperCase());
    } catch (err) {
      setError('Session not found or failed to join.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwipe = async (direction) => {
    const restaurant = restaurants[currentIndex];
    try {
      const res = await axios.post(`${API_BASE}/api/sessions/${sessionId}/swipe`, {
        userId,
        restaurantId: restaurant.id,
        direction
      });
      
      if (res.data.match) {
        setShowMatch(res.data.match);
        setMatches(prev => [...prev, res.data.match]);
      }
    } catch (err) {
      console.error('Swipe failed', err);
    }
    setCurrentIndex(prev => prev + 1);
  };

  const fetchMatches = async () => {
    if (!sessionId) return;
    try {
      const res = await axios.get(`${API_BASE}/api/sessions/${sessionId}/matches`);
      setMatches(res.data.matches);
    } catch (err) {
      console.error('Failed to fetch matches', err);
    }
  };

  const logout = () => {
    localStorage.clear();
    window.location.reload();
  };

  if (!sessionId || !userId) {
    return (
      <div className="min-h-screen bg-orange-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl p-8 border border-orange-100">
          <div className="flex flex-col items-center mb-8">
            <div className="w-20 h-20 bg-orange-500 rounded-2xl flex items-center justify-center text-white mb-4 shadow-lg">
              <Heart size={40} fill="white" />
            </div>
            <h1 className="text-4xl font-black text-gray-900 tracking-tight">BiteMate</h1>
            <p className="text-gray-500 mt-2 text-center">Swipe your way to a shared meal</p>
          </div>

          <div className="space-y-6">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Your Name</label>
              <input 
                type="text" 
                placeholder="Hungry Person" 
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none transition-all text-gray-800"
              />
            </div>

            <div className="pt-4 border-t border-gray-100">
              <label className="block text-sm font-semibold text-gray-700 mb-2">New Session (Zipcode)</label>
              <div className="flex gap-2">
                <input 
                  type="text" 
                  placeholder="90210" 
                  value={zipcode}
                  onChange={(e) => setZipcode(e.target.value)}
                  className="flex-1 px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none transition-all text-gray-800"
                />
                <button 
                  onClick={createSession}
                  disabled={loading}
                  className="bg-orange-500 hover:bg-orange-600 disabled:bg-orange-300 text-white font-bold px-6 py-3 rounded-xl transition-all shadow-md active:scale-95 flex items-center"
                >
                  {loading ? <Loader2 className="animate-spin" /> : 'Start'}
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-gray-100 text-center">
              <p className="text-sm text-gray-400 mb-4">OR JOIN EXISTING</p>
              <div className="flex gap-2">
                <input 
                  type="text" 
                  placeholder="CODE" 
                  value={displayCode}
                  onChange={(e) => setDisplayCode(e.target.value.toUpperCase())}
                  className="flex-1 px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none transition-all text-center font-mono text-xl tracking-widest text-gray-800"
                />
                <button 
                  onClick={() => joinSession(displayCode)}
                  disabled={loading}
                  className="bg-gray-900 hover:bg-black disabled:bg-gray-400 text-white font-bold px-6 py-3 rounded-xl transition-all shadow-md active:scale-95 flex items-center"
                >
                  {loading ? <Loader2 className="animate-spin" /> : 'Join'}
                </button>
              </div>
            </div>
            
            {error && <p className="text-red-500 text-sm text-center font-medium mt-2">{error}</p>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-orange-50 flex flex-col items-center p-4">
      <header className="w-full max-w-md flex justify-between items-center mb-8 py-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
            <Heart size={24} fill="currentColor" className="text-orange-500" />
            BiteMate
          </h1>
          <p className="text-xs text-orange-600 font-mono font-bold tracking-widest uppercase">
            Session: {displayCode}
          </p>
        </div>
        <button 
          onClick={logout}
          className="p-2 hover:bg-orange-100 rounded-full text-orange-600 transition-colors"
          title="Leave Session"
        >
          <LogOut size={20} />
        </button>
      </header>

      <main className="flex-1 w-full max-w-md relative flex flex-col items-center">
        {restaurants.length > 0 && currentIndex < restaurants.length ? (
          <div className="relative w-full h-[500px] flex items-center justify-center">
            <AnimatePresence>
              {restaurants.slice(currentIndex, currentIndex + 2).reverse().map((r, i) => (
                <SwipeCard 
                  key={r.id} 
                  restaurant={r} 
                  active={i === (restaurants.slice(currentIndex, currentIndex + 2).length - 1)}
                  onSwipe={handleSwipe}
                />
              ))}
            </AnimatePresence>
          </div>
        ) : (
          <div className="text-center py-20 bg-white rounded-3xl shadow-inner w-full border border-orange-100">
            <Sparkles size={48} className="mx-auto text-orange-300 mb-4" />
            <h2 className="text-xl font-bold text-gray-800">You've seen everything!</h2>
            <p className="text-gray-500 mt-2 px-8">Wait for your partner to finish swiping or check your matches.</p>
          </div>
        )}

        <div className="mt-12 w-full">
          <h3 className="text-sm font-bold text-gray-400 tracking-widest uppercase mb-4 px-2">Mutual Matches ({matches.length})</h3>
          <div className="grid grid-cols-2 gap-4">
            {matches.map((match) => (
              <motion.div 
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                key={match.id} 
                className="bg-white p-4 rounded-2xl shadow-sm border border-orange-100 flex flex-col items-center text-center"
              >
                <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center text-orange-500 mb-2">
                  <MapPin size={24} />
                </div>
                <p className="font-bold text-gray-800 text-sm truncate w-full">{match.name}</p>
                <p className="text-xs text-gray-500 truncate w-full">{match.cuisine}</p>
              </motion.div>
            ))}
            {matches.length === 0 && (
              <div className="col-span-2 py-8 text-center text-gray-400 italic text-sm">
                No matches yet. Keep swiping!
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Match Overlay */}
      <AnimatePresence>
        {showMatch && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 text-center"
          >
            <motion.div 
              initial={{ scale: 0.5, y: 100 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-white rounded-[40px] p-8 max-w-sm w-full relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-orange-400 via-red-500 to-orange-400" />
              <div className="w-24 h-24 bg-orange-500 rounded-3xl flex items-center justify-center text-white mx-auto mb-6 shadow-xl rotate-12">
                <Heart size={60} fill="white" />
              </div>
              <h2 className="text-4xl font-black text-gray-900 mb-2 italic">IT'S A MATCH!</h2>
              <p className="text-gray-600 mb-8 font-medium">You both want to eat at:</p>
              <div className="bg-orange-50 p-6 rounded-3xl mb-8">
                <h3 className="text-2xl font-bold text-orange-600">{showMatch.name}</h3>
                <p className="text-gray-500 mt-1">{showMatch.cuisine}</p>
              </div>
              <button 
                onClick={() => setShowMatch(null)}
                className="w-full py-4 bg-gray-900 hover:bg-black text-white font-black rounded-2xl transition-all shadow-lg active:scale-95"
              >
                KEEP SWIPING
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
