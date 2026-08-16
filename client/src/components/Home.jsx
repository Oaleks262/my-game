import { Link } from 'react-router-dom';
import GameRules from './GameRules';

export default function Home() {
  return <main className="shell hero">
    <div className="eyebrow">Соціальна гра для компанії</div>
    <h1>SPY<span>GAME</span></h1>
    <p className="lead">Усі знають локацію. Крім шпигуна. Ставте запитання, слухайте відповіді та знайдіть його раніше, ніж він здогадається.</p>
    <section className="game-choice"><GameCard game="spy" number="1" title="Шпигун" image="/art/spy-outcome.webp" alt="Гравці викривають шпигуна" description="Знайдіть того, хто не знає спільної локації." create="/lobby/create" join="/lobby/join"/><GameCard game="mafia" number="2" title="Мафія" image="/art/mafia-night.webp" alt="Ніч у місті після ходу мафії" description="Місто засинає. Мафія обирає жертву, а вдень усі шукають винних голосом." create="/mafia/lobby/create" join="/mafia/lobby/join"/><GameCard game="metro" number="3" title="Метро" image="/art/metro-exile.webp" alt="Гермодвері відділяють тих, хто вижив" description="Переконайте інших, що саме ви потрібні останній станції людства." create="/metro/lobby/create" join="/metro/lobby/join"/></section>
  </main>;
}

function GameCard({game,number,title,image,alt,description,create,join}){
  return <article className={`card game-choice-card ${game}-choice`}><img src={image} alt={alt}/><div className="game-choice-content"><div className="eyebrow">Гра №{number}</div><h2>{title}</h2><p>{description}</p><GameRules game={game}/><div className="choice-actions"><Link className="button primary" to={create}>Створити</Link><Link className="button" to={join}>Увійти</Link></div></div></article>;
}
