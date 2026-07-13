import express from 'express';
import dotenv from "dotenv";

dotenv.config();


const app = express();
import configRoutesFunction from './src/routes.js';

configRoutesFunction(app);

app.listen(3000, () => {
  console.log('Routes running on http://localhost:3000');
});