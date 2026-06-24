import React from 'react';
import { motion, useMotionValue, useTransform } from 'framer-motion';
import { Utensils, MapPin, Info } from 'lucide-react';

const SwipeCard = ({ restaurant, onSwipe, active }) => {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-200, 200], [-25, 25]);
  const opacity = useTransform(x, [-200, -150, 0, 150, 200], [0, 1, 1, 1, 0]);
  const likeOpacity = useTransform(x, [50, 150], [0, 1]);
  const nopeOpacity = useTransform(x, [-50, -150], [0, 1]);

  const handleDragEnd = (event, info) => {
    if (info.offset.x > 100) {
      onSwipe('like');
    } else if (info.offset.x < -100) {
      onSwipe('nope');
    }
  };

  if (!active) return null;

  return (
    <motion.div
      style={{ x, rotate, opacity, zIndex: 10 }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      onDragEnd={handleDragEnd}
      className="absolute w-full max-w-sm h-[500px] bg-white rounded-3xl shadow-xl overflow-hidden cursor-grab active:cursor-grabbing border border-gray-200"
    >
      <div className="h-2/3 bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center text-white relative">
        <Utensils size={100} strokeWidth={1} />
        
        {/* Swipe Indicators */}
        <motion.div 
          style={{ opacity: likeOpacity }}
          className="absolute top-10 left-10 border-4 border-green-500 text-green-500 font-bold text-4xl px-4 py-2 rounded-xl rotate-[-20deg]"
        >
          LIKE
        </motion.div>
        
        <motion.div 
          style={{ opacity: nopeOpacity }}
          className="absolute top-10 right-10 border-4 border-red-500 text-red-500 font-bold text-4xl px-4 py-2 rounded-xl rotate-[20deg]"
        >
          NOPE
        </motion.div>
      </div>

      <div className="p-6 h-1/3 flex flex-col justify-between bg-white text-gray-800">
        <div>
          <h2 className="text-2xl font-bold truncate">{restaurant.name}</h2>
          <div className="flex items-center text-gray-500 mt-2">
            <Info size={16} className="mr-2" />
            <span className="text-sm">{restaurant.cuisine}</span>
          </div>
          <div className="flex items-center text-gray-500 mt-1">
            <MapPin size={16} className="mr-2" />
            <span className="text-sm truncate">{restaurant.address}</span>
          </div>
        </div>
        
        <div className="flex justify-between mt-4">
          <button 
            onClick={() => onSwipe('nope')}
            className="w-14 h-14 rounded-full border-2 border-red-200 flex items-center justify-center text-red-500 hover:bg-red-50 transition-colors"
          >
            ✕
          </button>
          <button 
            onClick={() => onSwipe('like')}
            className="w-14 h-14 rounded-full border-2 border-green-200 flex items-center justify-center text-green-500 hover:bg-green-50 transition-colors"
          >
            ♥
          </button>
        </div>
      </div>
    </motion.div>
  );
};

export default SwipeCard;
