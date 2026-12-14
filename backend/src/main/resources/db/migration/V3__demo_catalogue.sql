INSERT INTO cities (id, name) VALUES
    ('C1','Mumbai'), ('C2','Hyderabad'), ('C3','Bengaluru'), ('C4','Chennai'),
    ('C5','Delhi'), ('C6','Pune'), ('C7','Kolkata');

INSERT INTO movies (id, title, cert, lang, genres, poster, likes) VALUES
    ('M1', 'Avengers: Doomsday', 'UA16+', 'English', ARRAY['Action', 'Adventure', 'Fantasy'], './assets/movie-poster.avif', '1.2M+'),
    ('M2', 'Monsoon Letters', 'U', 'Hindi', ARRAY['Drama', 'Romance'], NULL, '312K+'),
    ('M3', 'The Last Ferry', 'UA13+', 'English', ARRAY['Thriller', 'Mystery'], NULL, '188K+'),
    ('M4', 'Rangmahal', 'U', 'Marathi', ARRAY['Drama', 'Musical'], NULL, '96K+'),
    ('M5', 'Kaal Bhairav', 'UA16+', 'Telugu', ARRAY['Action', 'Drama'], NULL, '540K+'),
    ('M6', 'Paper Kites', 'U', 'English', ARRAY['Family', 'Comedy'], NULL, '74K+'),
    ('M7', 'Nilaa', 'UA13+', 'Tamil', ARRAY['Romance', 'Drama'], NULL, '205K+'),
    ('M8', 'Static', 'A', 'English', ARRAY['Horror', 'Thriller'], NULL, '61K+'),
    ('M9', 'Chal Bhai Chal', 'U', 'Hindi', ARRAY['Comedy', 'Family'], NULL, '148K+'),
    ('M10', 'Aranya', 'UA13+', 'Kannada', ARRAY['Adventure', 'Drama'], NULL, '88K+'),
    ('M11', 'Gold Coast', 'UA16+', 'Malayalam', ARRAY['Crime', 'Thriller'], NULL, '132K+'),
    ('M12', 'Tides of Dhaka', 'U', 'Bengali', ARRAY['Drama'], NULL, '41K+'),
    ('M13', 'Ink & Iron', 'A', 'English', ARRAY['Action', 'Crime'], NULL, '276K+'),
    ('M14', 'Garba Nights', 'U', 'Gujarati', ARRAY['Musical', 'Romance'], NULL, '58K+'),
    ('M15', 'Hikari', 'U', 'Japanese', ARRAY['Animation', 'Fantasy'], NULL, '99K+');

INSERT INTO theatres (id, city_id, name, area) VALUES
    ('aur-lp','C1','Aurora Cinemas','Lower Parel'),
    ('vtg-and','C1','Vantage Screens','Andheri (W)'),
    ('aur-ban','C2','Aurora Cinemas','Banjara Hills'),
    ('lum-hit','C2','Lumen Multiplex','HITEC City'),
    ('orb-kor','C3','Orbit Pictures','Koramangala'),
    ('str-whi','C3','Starline','Whitefield'),
    ('lum-vel','C4','Lumen Multiplex','Velachery'),
    ('vtg-roy','C4','Vantage Screens','Royapettah'),
    ('aur-sak','C5','Aurora Cinemas','Saket'),
    ('orb-dwa','C5','Orbit Pictures','Dwarka'),
    ('str-had','C6','Starline','Hadapsar'),
    ('lum-vim','C6','Lumen Multiplex','Viman Nagar'),
    ('vtg-sal','C7','Vantage Screens','Salt Lake'),
    ('orb-par','C7','Orbit Pictures','Park Street');

INSERT INTO screens (id, theatre_id, name)
SELECT id || '-' || n, id, 'Screen ' || n
FROM theatres CROSS JOIN generate_series(1,3) n;

INSERT INTO seats (screen_id, label, row_name, seat_number, block_number, category, price_paise)
SELECT s.id, r || n, r, n,
       CASE WHEN r = 'J' THEN CASE WHEN n <= 3 THEN 1 WHEN n <= 11 THEN 2 ELSE 3 END
            ELSE CASE WHEN n <= 4 THEN 1 WHEN n <= 14 THEN 2 ELSE 3 END END,
       CASE WHEN r <= 'C' THEN 'classic' WHEN r = 'J' THEN 'recliner' ELSE 'prime' END,
       CASE WHEN r <= 'C' THEN 24000 WHEN r = 'J' THEN 65000 ELSE 38000 END
FROM screens s
CROSS JOIN unnest(ARRAY['A','B','C','D','E','F','G','H','J']) r
CROSS JOIN generate_series(1, CASE WHEN r = 'J' THEN 14 ELSE 18 END) n;
