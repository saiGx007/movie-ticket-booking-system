-- Film metadata sources are listed in backend/README.md. All sessions are simulations.
-- Keep the film distinct from the language and programme of its Hyderabad screening.
CREATE TABLE hyderabad_programme (
    position_no smallint PRIMARY KEY CHECK (position_no BETWEEN 0 AND 20),
    movie_id text NOT NULL UNIQUE REFERENCES movies,
    runtime_minutes smallint NOT NULL CHECK (runtime_minutes BETWEEN 1 AND 240),
    series text NOT NULL CHECK (series IN ('DEC_2026','SPECIAL'))
);

CREATE TEMP TABLE hyd_films (
    position_no smallint PRIMARY KEY, title text UNIQUE, genres text, cert text, minutes smallint
) ON COMMIT DROP;

INSERT INTO hyd_films VALUES
    (0, 'Vrushakarma', 'Adventure,Fantasy,Supernatural,Thriller', 'UA16+', 170),
    (1, 'Idupu Kayitham', 'Comedy,Drama,Family,Romantic', 'UA16+', 161),
    (2, 'Alias Rukmini', 'Comedy,Drama,Romantic', 'UA16+', 140),
    (3, 'AOT - Aakasamlo Oka Tara', 'Drama,Romantic', 'UA13+', 159),
    (4, 'Ramayana', 'Action,Adventure,Drama', 'U', 195),
    (5, 'ENE Repeat', 'Comedy,Drama', 'UA16+', 163),
    (6, 'Bhootham Praytham', 'Comedy,Horror', 'UA16+', 119),
    (7, 'Mr Bhaarath', 'Action,Comedy,Romantic', 'U', 133),
    (8, 'Oo Torture Prema', 'Comedy,Drama,Romantic', 'UA16+', 124),
    (9, 'RRR', 'Action,Drama,Historical,Period', 'UA', 182),
    (10, 'Pushpa 2: The Rule', 'Action,Thriller', 'UA16+', 220),
    (11, 'Kalki 2898 AD', 'Action,Sci-Fi,Thriller', 'UA', 181),
    (12, 'Salaar: Part 1', 'Action,Thriller', 'A', 175),
    (13, 'Devara: Part 1', 'Action,Drama,Thriller', 'UA', 177),
    (14, 'Baahubali: The Beginning', 'Action,Drama,Historical', 'UA', 159),
    (15, 'Baahubali 2: The Conclusion', 'Action,Drama,Fantasy', 'UA', 168),
    (16, 'HIT: The Third Case', 'Crime,Mystery,Thriller', 'A', 157),
    (17, 'Sankranthiki Vasthunam', 'Action,Comedy,Romantic', 'UA13+', 144),
    (18, 'Game Changer', 'Action,Drama,Political', 'UA13+', 165),
    (19, 'OG', 'Action,Crime,Drama,Thriller', 'A', 154),
    (20, 'Mirai', 'Action,Adventure,Fantasy,Thriller', 'UA16+', 169);

INSERT INTO movies (id, title, cert, lang, genres, poster, likes)
SELECT 'M' || (16 + f.position_no), f.title, f.cert, 'Telugu', string_to_array(f.genres, ','),
       '/posters/M' || (16 + f.position_no) || '.svg', ''
FROM hyd_films f
WHERE NOT EXISTS (SELECT 1 FROM movies m WHERE lower(trim(m.title)) = lower(f.title));

INSERT INTO hyderabad_programme (position_no, movie_id, runtime_minutes, series)
SELECT f.position_no, (
    SELECT m.id FROM movies m WHERE lower(trim(m.title)) = lower(f.title)
    ORDER BY (m.lang = 'Telugu') DESC, m.id LIMIT 1
), f.minutes, CASE WHEN f.position_no < 9 THEN 'DEC_2026' ELSE 'SPECIAL' END
FROM hyd_films f;

-- First five venue names are real. Remaining venues and all auditorium details are fictional.
INSERT INTO theatres (id, city_id, name, area) VALUES
    ('hyd-01', 'C2', 'Prasads Multiplex', 'Khairtabad'),
    ('hyd-02', 'C2', 'PVR RK Cineplex', 'Banjara Hills'),
    ('hyd-03', 'C2', 'INOX Prism Mall', 'Gachibowli'),
    ('hyd-04', 'C2', 'Miraj Cinemas Geeta', 'Chandanagar'),
    ('hyd-05', 'C2', 'PVR Musarambagh', 'New Malakpet'),
    ('hyd-06', 'C2', 'Lumen Multiplex', 'Kukatpally'),
    ('hyd-07', 'C2', 'Aurora Cinemas', 'KPHB'),
    ('hyd-08', 'C2', 'Vantage Screens', 'Miyapur'),
    ('hyd-09', 'C2', 'Starline', 'Madhapur'),
    ('hyd-10', 'C2', 'Orbit Pictures', 'Secunderabad'),
    ('hyd-11', 'C2', 'Aurora Cinemas', 'Kondapur'),
    ('hyd-12', 'C2', 'Lumen Multiplex', 'Kompally'),
    ('hyd-13', 'C2', 'Vantage Screens', 'LB Nagar'),
    ('hyd-14', 'C2', 'Starline', 'Ameerpet'),
    ('hyd-15', 'C2', 'Orbit Pictures', 'Bachupally'),
    ('hyd-16', 'C2', 'Aurora Cinemas', 'Dundigal'),
    ('hyd-17', 'C2', 'Vantage Screens', 'Nizampet');

INSERT INTO screens (id, theatre_id, name)
SELECT id || '-1', id, 'Screen 1' FROM theatres
WHERE city_id='C2' AND id BETWEEN 'hyd-01' AND 'hyd-17' AND id ~ '^hyd-[0-9]{2}$';

-- Copy only the physical layout, never allocations or show status.
INSERT INTO seats (screen_id, label, row_name, seat_number, block_number, category, price_paise)
SELECT sc.id, template.label, template.row_name, template.seat_number,
       template.block_number, template.category, template.price_paise
FROM screens sc CROSS JOIN seats template
WHERE template.screen_id = 'aur-ban-1' AND sc.id ~ '^hyd-[0-9]{2}-1$'
  AND sc.theatre_id BETWEEN 'hyd-01' AND 'hyd-17';
