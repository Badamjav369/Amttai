-- Paid placement. A recipe's owner pays (by hand for now) and the team sets, in D1:
--   promo = 'spotlight'  the "recipe of the day" card at the top right of the home page (one at a time; several take turns by day)
--   promo = 'vip'        up to 4 first places of the Recipes page, in every search and category the recipe matches
--   promo_until          the end of the paid time (ISO, UTC); after it the recipe is an ordinary one again
-- Every promoted recipe carries a small "Онцлох · Зар" mark, so nobody mistakes it for the site's own pick.
ALTER TABLE recipes ADD COLUMN promo TEXT CHECK (promo IN ('spotlight', 'vip'));
ALTER TABLE recipes ADD COLUMN promo_until TEXT;
