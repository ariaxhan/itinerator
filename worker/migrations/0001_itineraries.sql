CREATE TABLE IF NOT EXISTS itineraries (
  owner_id TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  itinerary TEXT NOT NULL,
  answers TEXT NOT NULL CHECK(json_valid(answers)),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (owner_id, id)
);
