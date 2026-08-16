import { render, screen } from '@testing-library/react';
import App from './App';
test('renders all party games',()=>{render(<App/>);expect(screen.getByRole('heading',{name:'Шпигун'})).toBeTruthy();expect(screen.getByRole('heading',{name:'Мафія'})).toBeTruthy();expect(screen.getByRole('heading',{name:'Метро'})).toBeTruthy();});
