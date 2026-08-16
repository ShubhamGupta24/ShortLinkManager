import { LinkModel } from '../models/Link.js';
import { ClickModel } from '../models/Click.js';

export const RedirectController = {
  async redirect(req, res) {
    const { slug } = req.params;
    try {
      const link = await LinkModel.findBySlug(slug);
      if (!link) return res.status(404).send('Not found');

      if (link.disabled) return res.status(410).send('Gone');

      // Atomic, race-safe click reservation. See DECISIONS.md for why the
      // cap check and the increment must happen in one statement.
      const updated = await LinkModel.registerClickIfAllowed(link.id);
      if (!updated) {
        // Lost the race, or cap was already reached.
        return res.status(410).send('Gone');
      }

      await ClickModel.create(link.id, req.get('referer'));
      res.redirect(302, link.destination_url);
    } catch (err) {
      console.error(err);
      res.status(500).send('Server error');
    }
  },
};
