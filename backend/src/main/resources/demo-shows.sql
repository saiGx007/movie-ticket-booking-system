-- Four non-overlapping slots per screen. Only explicitly listed demo screens participate.
WITH venues(theatre_id, lineup) AS (
    VALUES ('aur-lp',1), ('vtg-and',2), ('aur-ban',1), ('lum-hit',2),
           ('orb-kor',1), ('str-whi',2), ('lum-vel',1), ('vtg-roy',2),
           ('aur-sak',1), ('orb-dwa',2), ('str-had',1), ('lum-vim',2),
           ('vtg-sal',1), ('orb-par',2)
), programme(lineup, auditorium, format, films) AS (
    VALUES (1, 1, 'IMAX 3D', ARRAY[1,5,3,1]),
           (1, 2, 'Dolby Atmos 2D', ARRAY[2,4,7,9]),
           (1, 3, 'ScreenX', ARRAY[6,8,10,13]),
           (2, 1, 'IMAX 2D', ARRAY[3,1,5,1]),
           (2, 2, '3D', ARRAY[15,11,12,14]),
           (2, 3, '4DX 3D', ARRAY[13,7,1,5])
), slots AS (
    SELECT sc.id AS screen_id, t.city_id, p.format, CAST(? AS date) + day_offset AS day,
           slot, m.id AS movie_id, m.lang
    FROM venues v JOIN theatres t ON t.id = v.theatre_id
    JOIN programme p ON p.lineup = v.lineup
    JOIN screens sc ON sc.id = t.id || '-' || p.auditorium
    CROSS JOIN generate_series(0, 7) day_offset
    CROSS JOIN generate_series(1,4) slot
    JOIN movies m ON m.id = 'M' || p.films[slot]
    WHERE (m.id <> 'M14' OR t.city_id IN ('C1','C6'))
      AND (m.id <> 'M4' OR t.city_id IN ('C1','C6'))
      AND (m.id <> 'M12' OR t.city_id IN ('C1','C7'))
), inserted AS (
    INSERT INTO shows (id, screen_id, movie_id, starts_at, format, lang)
    SELECT 'S-' || to_char(day, 'YYYYMMDD') || '-' || screen_id || '-' || slot,
           screen_id, movie_id,
           (day + (ARRAY[time '10:00',time '13:30',time '17:00',time '20:30'])[slot])
               AT TIME ZONE 'Asia/Kolkata',
           format,
           CASE WHEN movie_id = 'M1' AND slot = 2 THEN
               CASE city_id WHEN 'C2' THEN 'Telugu' WHEN 'C4' THEN 'Tamil' ELSE 'Hindi' END
               ELSE lang END
    FROM slots
    ON CONFLICT (screen_id, starts_at) DO NOTHING
    RETURNING id, screen_id
)
INSERT INTO show_seats (show_id, screen_id, seat_id, status)
SELECT i.id, i.screen_id, s.id,
       CASE WHEN s.label IN ('F9','F10') THEN 'AVAILABLE'
            WHEN mod(abs(hashtext(i.id || s.label)::bigint), 7) = 0 THEN 'BOOKED'
            ELSE 'AVAILABLE' END
FROM inserted i JOIN seats s ON s.screen_id = i.screen_id;
