import {
  BadgeDollarSign, BookOpen, Building, ChefHat, ClipboardCheck, ClipboardList, Clock, CloudRain, FileCheck, FileSignature, FileText,
  Flame, Gavel, GraduationCap, Hammer, HandCoins, Handshake, House, Landmark, Megaphone, Package, PaintRoller, Receipt, Scale,
  SearchCheck, ShieldCheck, ShoppingCart, Shuffle, SlidersHorizontal, Sparkles, Store, Swords, TicketPercent, TrendingUp, Truck,
  UserMinus, UserPlus, Users, Utensils, Wallet, Warehouse, Lock, CircleHelp, type LucideIcon,
} from 'lucide-react'

const MAP: Record<string, LucideIcon> = {
  'badge-dollar-sign': BadgeDollarSign, 'book-open': BookOpen, building: Building, 'chef-hat': ChefHat, 'clipboard-check': ClipboardCheck,
  'clipboard-list': ClipboardList, clock: Clock, 'cloud-rain': CloudRain, 'file-check': FileCheck, 'file-signature': FileSignature,
  'file-text': FileText, flame: Flame, gavel: Gavel, 'graduation-cap': GraduationCap, hammer: Hammer, 'hand-coins': HandCoins,
  handshake: Handshake, house: House, landmark: Landmark, megaphone: Megaphone, package: Package, 'paint-roller': PaintRoller,
  receipt: Receipt, scale: Scale, 'search-check': SearchCheck, 'shield-check': ShieldCheck, 'shopping-cart': ShoppingCart,
  shuffle: Shuffle, sliders: SlidersHorizontal, sparkles: Sparkles, store: Store, swords: Swords, 'ticket-percent': TicketPercent,
  'trending-up': TrendingUp, truck: Truck, 'user-minus': UserMinus, 'user-plus': UserPlus, users: Users, utensils: Utensils,
  wallet: Wallet, warehouse: Warehouse, lock: Lock,
}

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const C = MAP[name] ?? CircleHelp
  return <C size={size} strokeWidth={1.75} aria-hidden="true" />
}

export const hasIcon = (name: string) => name in MAP
