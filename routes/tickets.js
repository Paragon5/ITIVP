const express = require('express');
const auth = require('../middleware/auth');
const {
  listTickets,
  getTicket,
  createTicket,
  purchaseTickets,
  updateTicket,
  deleteTicket,
  payTicket,
  exportTickets
} = require('../controllers/ticketsController');

const router = express.Router();

router.use(auth);

router.get('/', listTickets);
router.get('/export', exportTickets);
router.post('/', createTicket);
router.post('/purchase', purchaseTickets);
router.post('/:id/pay', payTicket);
router.get('/:id', getTicket);
router.put('/:id', updateTicket);
router.delete('/:id', deleteTicket);

module.exports = router;
