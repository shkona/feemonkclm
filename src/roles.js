export const CHANNEL_PARTNER = "Channel Partner";

// Screens a Channel Partner may open ("new" is the + New Lead form)
export const CHANNEL_PARTNER_VIEWS = ["dashboard","pipeline","reports","new"];

export const isChannelPartner = user => user?.role === CHANNEL_PARTNER;
