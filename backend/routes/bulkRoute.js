import express from 'express';
import { submitBulkEnquiry } from '../controllers/bulkController.js';

const bulkRouter = express.Router();

bulkRouter.post('/enquiry', submitBulkEnquiry);

export default bulkRouter;
