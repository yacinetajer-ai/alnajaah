import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const root='dist';
const required=['index.html','robots.txt','lessons/index.html','about/index.html','contact/index.html','privacy/index.html','terms/index.html'];
for(const file of required){await readFile(join(root,file),'utf8');}
const robots=await readFile(join(root,'robots.txt'),'utf8');
assert.match(robots,/Sitemap: https:\/\/alnajaah-git\.vercel\.app\/sitemap\.xml/);
assert.doesNotMatch(robots,/Disallow:\s*\/admin\//);
const lessonRoot=join(root,'lessons');
const pages=[];
async function walk(dir){
  for(const entry of await readdir(dir,{withFileTypes:true})){
    const path=join(dir,entry.name);
    if(entry.isDirectory()) await walk(path);
    else if(entry.name==='index.html'&&!path.endsWith(join('lessons','index.html'))) pages.push(path);
  }
}
await walk(lessonRoot);
assert.ok(pages.length>0,'No static subject or lesson pages were generated');
const lessonFile=pages.find(path=>path.split(/[\\/]/).length>4)||pages[0];
const html=await readFile(lessonFile,'utf8');
assert.match(html,/<title>[^<]+<\/title>/);
assert.match(html,/<link rel="canonical" href="https:\/\/alnajaah-git\.vercel\.app\/lessons\//);
const block=html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
assert.ok(block,'Lesson page is missing a parseable JSON-LD script');
const data=JSON.parse(block[1]);
assert.ok(data['@graph']?.some(item=>item['@type']==='LearningResource'));
assert.ok(data['@graph']?.some(item=>item['@type']==='BreadcrumbList'));
assert.match(html,/<meta name="robots" content="index,follow">/);
console.log(JSON.stringify({requiredPages:required.length,generatedLessonPages:pages.length,jsonLd:'valid',robots:'valid'},null,2));
