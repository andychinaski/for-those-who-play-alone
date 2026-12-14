<script setup>
import SettingRow from '../components/SettingRow.vue';
import StatusLine from '../components/StatusLine.vue';
defineProps({transfer:Boolean});
</script>
<template>
  <h1>Правила партии</h1>
  <dl class="settings">
    <SettingRow label="Режим игры" :options="['Подкидной','С переводом']" :active="Number(transfer)"/>
    <SettingRow label="Колода" :options="['36 карт · по 6 на руку']"/>
    <SettingRow label="Первый ход" :options="['У кого младший козырь']"/>
    <SettingRow label="Предел атаки" :options="['До первого отбоя — 5 карт, затем 6']"/>
    <SettingRow label="Перевод" :options="[transfer ? 'Со второго розыгрыша' : 'Запрещён']"/>
  </dl>
  <StatusLine chat>Устраивают правила? Напиши «Продолжить» или укажи изменения.</StatusLine>
</template>
