import type { Category } from '../types/models';

export const OTHER_CATEGORY_ID = 'other';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'development', name: 'Development', color: '#60A5FA', type: 'productive', isDefault: true },
  { id: 'learning', name: 'Learning', color: '#A78BFA', type: 'productive', isDefault: true },
  { id: 'education', name: 'Education', color: '#38BDF8', type: 'productive', isDefault: true },
  { id: 'work', name: 'Work', color: '#34D399', type: 'productive', isDefault: true },
  { id: 'social-media', name: 'Social Media', color: '#FB7185', type: 'distracting', isDefault: true },
  { id: 'entertainment', name: 'Entertainment', color: '#F97316', type: 'distracting', isDefault: true },
  { id: 'news', name: 'News', color: '#FBBF24', type: 'neutral', isDefault: true },
  { id: 'shopping', name: 'Shopping', color: '#F472B6', type: 'neutral', isDefault: true },
  { id: 'finance', name: 'Finance', color: '#2DD4BF', type: 'neutral', isDefault: true },
  { id: OTHER_CATEGORY_ID, name: 'Other', color: '#94A3B8', type: 'neutral', isDefault: true },
];
