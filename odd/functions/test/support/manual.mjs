import {fightStore,roster} from "../../../../packages/odd-chainmail-rules/index.js";
import {cid,root,version} from "./expedition.mjs";

export function manual(g, fid, p, controller=p.uid) {
  const hero = g.read(root+"/characters/"+p.id);
  const state = {
    phase:"setup", width:20, height:10, nextId:3, chests:[],
    walls:Array.from({length:10},()=>Array(20).fill(false)),
    figures:[
      {...roster.toFigure(hero,{id:1,side:"A"}),x:2,y:5,placed:true},
      {id:2,side:"B",kind:"monster",monsterKey:"goblin",name:"Goblin",ac:6,x:15,y:5,placed:true}
    ]
  };
  return g.request("ref","oddCreateFight",{cid,fid,title:"Patrol "+fid,rules:version,
    fight:fightStore.toStored(state),control:{1:controller,2:"game"}});
}
