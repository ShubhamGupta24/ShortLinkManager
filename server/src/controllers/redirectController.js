import { LinkModel } from '../models/Link.js';
import { ClickModel } from '../models/Click.js';

// Redirect controller: resolve `slug` -> link row, ensure link is active and
// under cap, record the click, then redirect the client. The critical step
// is the atomic reservation (`registerClickIfAllowed`) which prevents races
// that could allow more clicks than the `click_cap` permits.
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

      // Persist the click event (non-transactional with the increment; the
      // increment guarantees the cap invariant, while clicks provide history).
      await ClickModel.create(link.id, req.get('referer'));
      res.redirect(302, link.destination_url);
    } catch (err) {
      console.error(err);
      res.status(500).send('Server error');
    }
  },
};
