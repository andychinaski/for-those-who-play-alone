<script setup>
import SettingRow from '../components/SettingRow.vue';
import StatusLine from '../components/StatusLine.vue';
defineProps({transfer:Boolean,game:String});
const params = new URLSearchParams(location.search);
const selected = (key,values)=>Math.max(0,values.indexOf(params.get(key)));
</script>
<template>
  <h1>Правила партии</h1>
  <dl v-if="game==='battleship'" class="settings">
    <SettingRow label="Первый ход" :options="['Ты','ИИ-агент','Жребий']" :active="selected('first',['human','model','random'])"/>
    <SettingRow label="При попадании" :options="['Ещё выстрел','Смена хода']" :active="Number(params.get('repeat')==='false')"/>
    <SettingRow label="Поле" :options="['10 × 10 · от А1 до К10']"/>
    <SettingRow label="Флот" :options="['10 кораблей · 20 палуб']"/>
    <SettingRow label="Расстановка" :options="['Вручную или случайно · без касаний']"/>
  </dl>
  <dl v-else-if="game==='chess'" class="settings">
    <SettingRow label="Твой цвет" :options="['Белые','Чёрные','Жребий']" :active="selected('color',['white','black','random'])"/>
    <SettingRow label="Первый ход" :options="['Белые']"/>
    <SettingRow label="Время" :options="['Без ограничения']"/>
    <SettingRow label="Ходы в чате" :options="['Например, e2e4 или O-O']"/>
    <SettingRow label="Ничья" :options="['Пат, недостаток материала, троекратное повторение или 50 ходов без взятий и ходов пешками']"/>
  </dl>
  <dl v-else class="settings">
    <SettingRow label="Режим игры" :options="['Подкидной','С переводом']" :active="Number(transfer)"/>
    <SettingRow label="Колода" :options="['36 карт · по 6 на руку']"/>
    <SettingRow label="Первый ход" :options="['У кого младший козырь']"/>
    <SettingRow label="Предел атаки" :options="['До первого отбоя — 5 карт, затем 6']"/>
    <SettingRow label="Перевод" :options="[transfer ? 'Со второго розыгрыша' : 'Запрещён']"/>
  </dl>
  <StatusLine chat>Устраивают правила? Напиши «Продолжить» или укажи изменения.</StatusLine>
</template>
