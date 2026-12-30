import { useMemo, useState } from 'react';
import { ArrowRight, Clock3, MapPin, Utensils } from 'lucide-react';
import './restaurant-demo.css';

type Dish = { name:string; description:string; price:number; category:'Breakfast'|'Mains'|'Desserts'|'Drinks' };
const dishes:Dish[]=[
  {name:'Garden Herb Omelette',description:'Three-egg omelette, garden herbs, toasted sourdough.',price:1250,category:'Breakfast'},
  {name:'Harbour French Toast',description:'Brioche, cinnamon, seasonal fruit and honey.',price:1450,category:'Breakfast'},
  {name:'Charcoal Chicken Plate',description:'Herb-marinated chicken, rice pilaf and house salad.',price:2150,category:'Mains'},
  {name:'Coastal Grilled Fish',description:'Grilled fish, lemon butter and roasted vegetables.',price:2850,category:'Mains'},
  {name:'Mushroom Cream Pasta',description:'Penne, sautéed mushrooms and parmesan-style sauce.',price:1950,category:'Mains'},
  {name:'Date & Walnut Pudding',description:'Warm date sponge with vanilla custard.',price:950,category:'Desserts'},
  {name:'Chocolate Tart',description:'Dark chocolate ganache in a crisp pastry shell.',price:1100,category:'Desserts'},
  {name:'Citrus Cooler',description:'Fresh citrus, mint and sparkling water.',price:650,category:'Drinks'},
  {name:'Iced Spanish Latte',description:'Chilled espresso with creamy milk.',price:850,category:'Drinks'},
];
const categories=['All','Breakfast','Mains','Desserts','Drinks'] as const;
type Category=typeof categories[number];

export default function RestaurantDemo(){
  const [category,setCategory]=useState<Category>('All');
  const [menuOpen,setMenuOpen]=useState(false);
  const visible=useMemo(()=>category==='All'?dishes:dishes.filter(d=>d.category===category),[category]);
  const money=(value:number)=>'PKR '+value.toLocaleString('en-PK');
  return <div className="restaurant-demo">
    <div className="demo-ribbon">CONCEPT DEMO · FICTIONAL SAMPLE RESTAURANT</div>
    <a className="rd-skip-link" href="#rd-main-content">Skip to content</a>
    <header className="rd-header">
      <a className="rd-brand" href="#home" aria-label="Harbour Table home"><span className="rd-brand-mark"><Utensils size={18}/></span><span>HARBOUR <b>TABLE</b><small>GOOD FOOD, GOOD COMPANY</small></span></a>
      <button className="rd-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="rd-navigation" onClick={()=>setMenuOpen(v=>!v)}>{menuOpen?'Close':'Menu'}</button>
      <nav id="rd-navigation" className={menuOpen?'rd-nav is-open':'rd-nav'} aria-label="Main navigation">
        {['Home','Menu','Our Story','Visit'].map((item,i)=><a key={item} href={['#home','#menu','#story','#visit'][i]} onClick={()=>setMenuOpen(false)}>{item}</a>)}
        <a className="rd-nav-cta" href="#menu" onClick={()=>setMenuOpen(false)}>Explore menu <ArrowRight size={15}/></a>
      </nav>
    </header>
    <main id="rd-main-content">
      <section className="rd-hero" id="home">
        <div className="rd-hero-copy">
          <p className="rd-kicker">A FICTIONAL KARACHI DINING CONCEPT</p>
          <h1>Gather around<br/><em>something good.</em></h1>
          <p className="rd-lead">Thoughtful plates, familiar flavours and a welcoming table. This sample experience shows how a restaurant can present its menu and essential details on every screen.</p>
          <div className="rd-hero-actions"><a href="#menu" className="rd-button">Discover the menu <ArrowRight size={16}/></a><a href="#visit" className="rd-text-link">Plan your visit</a></div>
          <div className="rd-hero-note"><span/> SAMPLE CONTENT · NOT A REAL BUSINESS</div>
        </div>
        <div className="rd-hero-art" aria-label="Decorative illustration of a dining table" role="img"><div className="rd-art-sun"/><div className="rd-art-plate"><div className="rd-art-food">✳</div></div><div className="rd-art-leaf leaf-one"/><div className="rd-art-leaf leaf-two"/><span className="rd-art-caption">THE HARBOUR TABLE<br/>DINING CONCEPT</span></div>
      </section>
      <section className="rd-intro" id="story"><div className="rd-section-label">01 / OUR APPROACH</div><div><h2>A place to slow down<br/>and savour the moment.</h2><p>Harbour Table is a fictional restaurant concept created for this website demonstration. The sample layout is designed to make the menu, location details and key information simple to find on mobile and desktop.</p></div></section>
      <section className="rd-menu-section" id="menu">
        <div className="rd-menu-heading"><div><div className="rd-section-label">02 / FROM OUR SAMPLE KITCHEN</div><h2>The menu<span>.</span></h2><p>Illustrative dishes and prices for layout testing only.</p></div><div className="rd-menu-stamp">MADE TO<br/>GATHER</div></div>
        <div className="rd-filters" role="group" aria-label="Filter menu by category">{categories.map(c=><button key={c} type="button" className={category===c?'active':''} aria-pressed={category===c} onClick={()=>setCategory(c)}>{c}</button>)}</div>
        <div className="rd-dishes" aria-live="polite">{visible.map((dish,i)=><article className="rd-dish" key={dish.name}><div className="rd-dish-number">{String(i+1).padStart(2,'0')}</div><div className="rd-dish-copy"><h3>{dish.name}</h3><p>{dish.description}</p><span>{dish.category}</span></div><strong>{money(dish.price)}</strong></article>)}</div>
        <p className="rd-menu-disclaimer">All menu items and prices are fictional sample content and do not represent a real restaurant.</p>
      </section>
      <section className="rd-visit" id="visit"><div><div className="rd-section-label">03 / FIND YOUR TABLE</div><h2>Make room for<br/><em>good moments.</em></h2><p>This is placeholder information for the concept demo. No real address, phone number or opening hours are provided.</p></div><div className="rd-visit-card"><div><MapPin size={19}/><span><b>Location</b><small>Demo data — no real location</small></span></div><div><Clock3 size={19}/><span><b>Opening hours</b><small>Sample only — hours not confirmed</small></span></div><button type="button" disabled aria-disabled="true">Enquiries unavailable in demo</button><small className="rd-disabled-note">No messages or bookings can be sent from this page.</small></div></section>
    </main>
    <footer className="rd-footer"><a className="rd-brand" href="#home"><span className="rd-brand-mark"><Utensils size={17}/></span><span>HARBOUR <b>TABLE</b><small>GOOD FOOD, GOOD COMPANY</small></span></a><span>FICTIONAL CONCEPT DEMO · NOT A CUSTOMER WEBSITE</span><a href="#home">Back to top ↑</a></footer>
  </div>;
}
