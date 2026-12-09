export const MARKET_CODES = ['US', 'GB', 'CA', 'AU', 'IN', 'ZA', 'NG'] as const
export type MarketCode = (typeof MARKET_CODES)[number]

// location_code values are DataForSEO / Google Ads geo targets.
export const MARKETS: Record<MarketCode, {name: string; location: number}> = {
  US: {name: 'United States', location: 2840},
  GB: {name: 'United Kingdom', location: 2826},
  CA: {name: 'Canada', location: 2124},
  AU: {name: 'Australia', location: 2036},
  IN: {name: 'India', location: 2356},
  ZA: {name: 'South Africa', location: 2710},
  NG: {name: 'Nigeria', location: 2566},
}

// Starting seeds per niche. Pick "Custom" in the UI and type a topic to override these.
export const NICHES: Record<string, string[]> = {
  'Dogs and puppies': ['new puppy', 'puppy separation anxiety', 'dog barking', 'dog reactivity'],
  'Cats': ['new kitten', 'cat litter box problems', 'cat anxiety', 'senior cat care'],
  'Pet loss and grief': ['grieving the loss of a pet', 'pet euthanasia decision', 'pet loss'],
  'Single parents': ['single mom', 'single dad', 'single parent budget', 'single mom burnout'],
  'New parents': ['newborn sleep', 'toddler tantrums', 'postpartum recovery', 'potty training'],
  'Grief and loss': ['grief', 'losing a parent', 'coping with loss', 'grief after divorce'],
  'Personal finance': ['emergency fund', 'getting out of debt', 'budgeting paycheck to paycheck', 'sinking funds'],
  'Career and work': ['career change', 'job interview anxiety', 'toxic boss', 'burnout at work'],
  'Relationships': ['after a breakup', 'communication in marriage', 'dating after divorce', 'setting boundaries'],
  'Mental wellness': ['overthinking', 'social anxiety', 'sleep anxiety', 'burnout recovery'],
  'Fitness at home': ['home workout beginners', 'weight loss after 40', 'back pain exercises', 'walking plan'],
  'Home and organizing': ['declutter overwhelmed', 'small apartment organization', 'cleaning schedule', 'moving checklist'],
  'Students': ['study plan', 'exam anxiety', 'college application essay', 'procrastination'],
  'Small business': ['start side hustle', 'freelance pricing', 'first customers', 'etsy shop'],
}
