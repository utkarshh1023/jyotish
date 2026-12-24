-- Exactly the tables the first release created through Hibernate.
-- On an existing database these statements do nothing, so live data is kept.
CREATE TABLE IF NOT EXISTS services (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  price DECIMAL(38,2) NOT NULL,
  duration INT NOT NULL,
  image_url VARCHAR(255),
  active BIT(1),
  created_at DATETIME(6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS bookings (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(255), email VARCHAR(255), phone VARCHAR(255),
  date_of_birth DATE, birth_time TIME(6), birth_place VARCHAR(255),
  qualification VARCHAR(255), question TEXT,
  service_id BIGINT,
  payment_status VARCHAR(255), booking_status VARCHAR(255),
  created_at DATETIME(6),
  CONSTRAINT fk_booking_service FOREIGN KEY (service_id) REFERENCES services(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
