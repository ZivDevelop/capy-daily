import './style.css';
import { boot } from './ui/screens';

const root = document.getElementById('app');
if (!root) throw new Error('#app missing');
boot(root);
