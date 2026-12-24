-- Confirmation wording for bookings that need no payment, and for payments that arrive after the chosen time was released.
INSERT IGNORE INTO notification_templates (code, channel, subject, body) VALUES
 ('BOOKING_CONFIRMED','EMAIL','Booking #{{bookingId}} is confirmed','Namaste {{name}},\n\nYour booking for {{service}} is confirmed. {{when}}\n\nconsultASTRO'),
 ('BOOKING_NEEDS_TIME','EMAIL','Payment received for booking #{{bookingId}}: a new time is needed','Namaste {{name}},\n\nYour payment of {{amount}} for {{service}} was received. The time you chose is no longer reserved, so we will contact you to arrange a new one.\n\nconsultASTRO');
