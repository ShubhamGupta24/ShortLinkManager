import { LinkModel, serialize } from '../models/Link.js';
import { ClickModel, buildLast7DaySeries } from '../models/Click.js';
import { randomSlug, isValidSlug, isValidUrl } from '../slug.js';
import { summarizeClicks } from '../ai.js';

// Controller for link management API: create, list, get, update (disable),
// and delete. Validation is performed here and the controller translates
// model rows to the API `serialize` shape.
export const LinksController = {
  async create(req, res) {
    const { destinationUrl, slug, cap } = req.body ?? {};

    // Validate inputs early; return clear 4xx errors for client mistakes.
    if (!isValidUrl(destinationUrl)) {
      return res.status(400).json({ error: 'destinationUrl must be a valid http(s) URL' });
    }
    if (slug !== undefined && slug !== '' && !isValidSlug(slug)) {
      return res.status(400).json({
        error: 'slug must be 3-64 characters: letters, numbers, hyphens, underscores only',
      });
    }
    let clickCap = null;
    if (cap !== undefined && cap !== null && cap !== '') {
      clickCap = Number(cap);
      if (!Number.isInteger(clickCap) || clickCap <= 0) {
        return res.status(400).json({ error: 'cap must be a positive integer' });
      }
    }

    // Custom slug that's already taken -> reject with 409 and let the
    // caller choose another. See DECISIONS.md.
    const wantsCustomSlug = Boolean(slug);
    let finalSlug = wantsCustomSlug ? slug : randomSlug();

    try {
      if (wantsCustomSlug) {
        if (await LinkModel.slugExists(finalSlug)) {
          return res.status(409).json({ error: `Slug "${finalSlug}" is already taken` });
        }
      } else {
        // Auto-generated: retry on the rare collision instead of bothering the user.
        for (let attempts = 0; attempts < 5; attempts++) {
          if (!(await LinkModel.slugExists(finalSlug))) break;
          finalSlug = randomSlug();
        }
      }

      const row = await LinkModel.create({ slug: finalSlug, destinationUrl, clickCap });
      res.status(201).json(serialize(row));
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: `Slug "${finalSlug}" is already taken` });
      }
      console.error(err);
      res.status(500).json({ error: 'Failed to create link' });
    }
  },

  async list(req, res) {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize, 10) || 10));
    const search = (req.query.search || '').trim();

    try {
      const { rows, total } = await LinkModel.list({ search, page, pageSize });
      res.json({ items: rows.map(serialize), total, page, pageSize });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to list links' });
    }
  },

  async getById(req, res) {
    const { id } = req.params;
    try {
      const row = await LinkModel.findById(id);
      if (!row) return res.status(404).json({ error: 'Link not found' });

      const countsByDay = await ClickModel.dailyCountsLast7Days(id);
      const { dailyCounts, total } = buildLast7DaySeries(countsByDay);

      res.json({ ...serialize(row), dailyCounts, totalLast7Days: total });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to load link' });
    }
  },

  async summary(req, res) {
    const { id } = req.params;
    try {
      const row = await LinkModel.findById(id);
      if (!row) return res.status(404).json({ error: 'Link not found' });

      const countsByDay = await ClickModel.dailyCountsLast7Days(id);
      const { dailyCounts, total } = buildLast7DaySeries(countsByDay);

      // Optional AI-generated summary; falls back to a canned message.
      const aiSummary = await summarizeClicks({
        slug: row.slug,
        destinationUrl: row.destination_url,
        dailyCounts,
        total,
      });

      const summary =
        aiSummary ||
        (total === 0
          ? `No clicks recorded on /r/${row.slug} in the last 7 days.`
          : `/r/${row.slug} recorded ${total} click${total === 1 ? '' : 's'} over the last 7 days.`);

      res.json({ summary, aiGenerated: Boolean(aiSummary) });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to generate summary' });
    }
  },

  async update(req, res) {
    const { id } = req.params;
    const { disabled } = req.body ?? {};
    if (typeof disabled !== 'boolean') {
      return res.status(400).json({ error: 'disabled (boolean) is required' });
    }
    try {
      const row = await LinkModel.setDisabled(id, disabled);
      if (!row) return res.status(404).json({ error: 'Link not found' });
      res.json(serialize(row));
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to update link' });
    }
  },

  async remove(req, res) {
    const { id } = req.params;
    try {
      const deleted = await LinkModel.delete(id);
      if (!deleted) return res.status(404).json({ error: 'Link not found' });
      res.status(204).send();
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to delete link' });
    }
  },
};
