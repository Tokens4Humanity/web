// A searchable, single-choice field. Only a value supplied by the server can be committed.
export class Select {
  constructor(input){
    this.input=input
    this.values=[]
    this.index=-1
    this.list=document.createElement('div')
    this.list.id=input.id+'-list'
    this.list.setAttribute('role','listbox')
    this.list.setAttribute('aria-label',input.labels[0].textContent)
    this.list.hidden=true
    input.setAttribute('role','combobox')
    input.setAttribute('aria-autocomplete','list')
    input.setAttribute('aria-expanded','false')
    input.setAttribute('aria-controls',this.list.id)
    input.after(this.list)
    input.addEventListener('focus',()=>this.open())
    input.addEventListener('click',()=>{if(this.list.hidden)this.open()})
    input.addEventListener('input',()=>this.filter(input.value.trim().toLowerCase()))
    input.addEventListener('keydown',event=>{
      if(event.isComposing)return
      if(['ArrowDown','ArrowUp'].includes(event.key)){
        event.preventDefault()
        if(this.list.hidden){this.open();return}
        this.highlight(this.cursor+(event.key==='ArrowDown'?1:-1))
      }else if(!this.list.hidden && ['Enter','Escape'].includes(event.key)){
        event.preventDefault()
        if(event.key==='Enter'&&this.matches.length)this.choose(this.matches[this.cursor])
        else this.close()
      }
    })
    input.addEventListener('blur',()=>this.close())
    this.list.addEventListener('pointerdown',event=>event.preventDefault())
    this.list.addEventListener('click',event=>{
      const option=event.target.closest('[role=option]')
      if(option)this.choose(Number(option.dataset.index))
    })
  }
  set(values,index=0){
    this.values=values
    this.choose(values[index]?index:(values.length?0:-1))
  }
  choose(index){
    this.index=index
    this.close()
  }
  close(){
    this.list.hidden=true
    this.input.value=this.values[this.index]||''
    this.input.setAttribute('aria-expanded','false')
    this.input.removeAttribute('aria-activedescendant')
    this.list.replaceChildren()
  }
  open(){
    this.input.select()
    this.filter('')
  }
  filter(query){
    this.matches=[]
    this.list.replaceChildren()
    this.values.forEach((value,i)=>{
      if(!value.toLowerCase().includes(query))return
      this.matches.push(i)
      const option=document.createElement('div')
      option.id=this.list.id+'-'+i
      option.dataset.index=String(i)
      option.setAttribute('role','option')
      option.setAttribute('aria-selected',String(i===this.index))
      option.textContent=value
      this.list.append(option)
    })
    if(!this.matches.length){
      const empty=document.createElement('div')
      empty.textContent='No matching verified email'
      empty.setAttribute('role','status')
      this.list.append(empty)
    }
    this.list.hidden=false
    this.input.setAttribute('aria-expanded','true')
    this.highlight(Math.max(0,this.matches.indexOf(this.index)))
  }
  highlight(index){
    const len=this.matches.length
    if(!len){this.input.removeAttribute('aria-activedescendant');return}
    this.cursor=(index+len)%len
    const option=this.list.children[this.cursor]
    for(const node of this.list.children)node.classList.toggle('active',node===option)
    this.input.setAttribute('aria-activedescendant',option.id)
    option.scrollIntoView({block:'nearest'})
  }
}
