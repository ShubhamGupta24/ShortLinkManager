import { Router } from 'express';
import { LinksController } from '../controllers/linksController.js';

const router = Router();

router.post('/', LinksController.create);
router.get('/', LinksController.list);
router.get('/:id', LinksController.getById);
router.get('/:id/summary', LinksController.summary);
router.patch('/:id', LinksController.update);
router.delete('/:id', LinksController.remove);

export default router;
