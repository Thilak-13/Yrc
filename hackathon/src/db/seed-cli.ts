import { db } from "./index";
import { seed } from "./seed";

seed(db)
  .then((counts) => {
    console.log("Seeded YRC Hackathon 2027 (placeholder data):", counts);
    process.exit(0);
  })
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
