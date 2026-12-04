// Gives the front end the allowed values and limits, so they are defined only in validation.js.
import { Router } from 'express';
import { BUILDINGS, CATEGORIES, PRIORITIES, STATUSES, LIMITS } from '../validation.js';

const router = Router();

router.get('/', (req, res) => {
  res.json({
    buildings: BUILDINGS,
    categories: CATEGORIES,
    priorities: PRIORITIES,
    statuses: STATUSES,
    limits: LIMITS,
  });
});

export default router;
