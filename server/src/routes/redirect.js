import { Router } from 'express';
import { RedirectController } from '../controllers/redirectController.js';

const router = Router();

router.get('/:slug', RedirectController.redirect);

export default router;
