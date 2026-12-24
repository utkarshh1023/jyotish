-- Long text for a service's own page, and people who asked for the newsletter.
ALTER TABLE services ADD COLUMN details TEXT;

CREATE TABLE newsletter_subscribers (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL, language VARCHAR(5) NOT NULL DEFAULT 'en',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_subscriber (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- The home page now shows every consultation in a carousel. Services the owner has already edited are left alone.
UPDATE services SET featured = 1 WHERE active = 1 AND version = 0 AND deleted_at IS NULL;

-- New subjects, closed until the owner sets a price and opens them. A fresh install gets them from the seed instead.
INSERT INTO services (slug, title, description, category, price, duration, active, featured, sort_order, created_at)
SELECT n.slug, n.title, n.description, n.category, n.price, 60, 0, 1, n.sort_order, UTC_TIMESTAMP(3) FROM (
  SELECT 'finance-consultation' AS slug, 'Finance Consultation' AS title, 'How your chart describes earning, saving and risk. This is not investment advice.' AS description, 'Finance' AS category, 999 AS price, 20 AS sort_order
  UNION ALL SELECT 'family-and-personal-life', 'Family and Personal Life', 'Home, parents, children and the relationships closest to you.', 'Relationships', 999, 21
  UNION ALL SELECT 'complete-kundli-analysis', 'Complete Kundli Analysis', 'Your whole chart read in one sitting: houses, dashas, divisional charts and the years ahead.', 'Complete reading', 1999, 22
) n WHERE (SELECT COUNT(*) FROM services) > 0 AND NOT EXISTS (SELECT 1 FROM services s WHERE s.slug = n.slug);
