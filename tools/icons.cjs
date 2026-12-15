const fs = require('node:fs');
const icons = require('lucide');
const names = 'Trophy CalendarDays Users Monitor Share2 Plus ChevronDown ChevronRight ChevronLeft Ellipsis LayoutGrid Network ListFilter ListChecks History Check CheckCheck CircleCheck CircleHelp Clock Clock3 Minus Maximize Minimize Expand Shrink Scan Search X Copy Download Eye EyeOff Shuffle Play Radio MapPin ExternalLink FileDown Printer RefreshCw ArrowRight ArrowLeft Undo2 Pencil Settings Volleyball CircleDot Medal Flag Shield Sun Moon Zap Mountain Snowflake Orbit Activity Flame Wind Waves Star Compass Rocket FastForward Bolt Hand MousePointer2 RotateCcw Link ClipboardCheck TriangleAlert Info Pause Tv MonitorPlay LayoutList CirclePlay CalendarClock UserRound GalleryHorizontalEnd Target CircleDashed ChartNoAxesColumn Trophy Crown Swords Lock KeyRound Save ArrowUpRight GripVertical ZoomIn ZoomOut Palette Gamepad2 Dumbbell Paintbrush'.split(' ');
const paths = {};
for(const n of names){
 if (!icons[n]) { console.log('Missing',n);continue; }
 paths[n]=icons[n].map(([tag,props])=>'<'+tag+' '+Object.entries(props).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('');
}
fs.writeFileSync('app/public/icons.js','// Lucide · ISC license in ../LICENSE-lucide.txt\nconst glyphs = '+JSON.stringify(paths,null,2)+';\n');
fs.copyFileSync(require.resolve('lucide').split('dist')[0]+'LICENSE','app/LICENSE-lucide.txt');
