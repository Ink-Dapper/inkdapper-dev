import {
  ShoppingCart, ShieldCheck, Heart, Briefcase, PartyPopper, Truck, Star, RotateCcw, Instagram, MessageSquareWarning, BarChart3, Zap, TrendingUp,
} from 'lucide-react';

export const AUTOMATION_ICONS = {
  ShoppingCart, ShieldCheck, Heart, Briefcase, PartyPopper, Truck, Star, RotateCcw, Instagram, MessageSquareWarning, BarChart3, TrendingUp,
};

export const automationIcon = (name) => AUTOMATION_ICONS[name] || Zap;

export const CATEGORY_STYLE = {
  Sales: 'bg-orange-50 text-orange-600',
  Retention: 'bg-emerald-50 text-emerald-600',
  Marketing: 'bg-pink-50 text-pink-600',
  Operations: 'bg-sky-50 text-sky-600',
};
