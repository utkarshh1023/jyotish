# How charts are calculated

Engine version `consultastro-1.0.0` (`VedicEngine.VERSION`, stored with every saved report).

| Step | Method |
|---|---|
| Local time to UTC | IANA time zone rules for the birthplace, including historic offsets (for example India at +06:30 in 1942-45) |
| Sun, planets | Truncated VSOP87, light-time and aberration corrected, IAU 2006 precession, abridged IAU 2000B nutation |
| Moon | Brown's lunar theory (Montenbruck and Pfleger form) |
| Rahu, Ketu | Mean node |
| Ayanamsa | Lahiri (default), Raman, Krishnamurti; J2000 value carried by general precession |
| Lagna | Apparent sidereal time, true obliquity |
| Houses | Whole sign |
| Aspects | 7th for all; Mars 4, 8; Jupiter 5, 9; Saturn 3, 10. Rahu and Ketu excluded because traditions disagree |
| Combustion (degrees from Sun) | Moon 12, Mars 17, Mercury 14 (12 retrograde), Jupiter 11, Venus 10 (8 retrograde), Saturn 15 |
| Divisional charts | Parashara: D1 2 3 4 7 9 10 12 16 20 24 27 30 40 45 60 |
| Dasha | Vimshottari, three levels, 365.25-day year |
| Compatibility | 36-point Ashtakoota. Vashya and Yoni tables vary slightly between texts |
| Manglik | Mars in 1, 4, 7, 8 or 12 from Lagna or Moon. No cancellation rules are applied |

## Accuracy
`VedicEngineTest` compares 60 random moments between 1850 and 2100 with stored Swiss Ephemeris 2.10.03 values.
Worst difference: planets 0.015°, Lagna 0.0005°, ayanamsa 0.000001°. Supported birth years: 1800-2149, up to 66° latitude.

## Licensing
The ephemeris is a Java port of Astronomy Engine (MIT, © Don Cross), so there is no AGPL obligation or paid licence. Swiss Ephemeris
was used only to produce the reference numbers and is not part of the product. Birthplaces come from GeoNames (CC BY 4.0), which must stay credited on the site.

Never change a formula without raising the version and reviewing the reference test.
