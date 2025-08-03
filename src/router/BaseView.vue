<script setup lang="ts">

</script>

<template>
  <div class="base-view-container">
    <slot></slot>
  </div>
</template>

<style scoped>
.base-view-container {
  display: flex;
  flex-direction: column;
  width: 98vw;
  height: 88svh;
  padding: 10px;
  overflow: hidden;
  justify-items: center;
  align-items: center;
}
</style>
