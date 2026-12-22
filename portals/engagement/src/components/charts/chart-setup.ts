import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip } from 'chart.js';

// Chart.js keeps one global registry; this is everything the console draws.
ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);
